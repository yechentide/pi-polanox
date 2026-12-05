import type { ExtensionContext, SessionEntry } from "@earendil-works/pi-coding-agent";
import { resolveContextTokens, type ContextComposition } from "../composer/context-usage.ts";

type UsageTotals = { input: number; output: number; cacheRead: number; cacheWrite: number; cost: number };
type CostBucket = { cost: number; tokens: number };
export type UsageTiming = { turnStartedAt?: number; lastTurnMs?: number | null; composition?: ContextComposition };

export type UsageSnapshot = {
  name?: string;
  file?: string;
  id: string;
  model: string;
  thinking: string;
  context?: { tokens: number | null; window: number; percent: number | null };
  composition: ContextComposition;
  idle: boolean;
  turnStartedAt?: number;
  lastTurnMs?: number | null;
  messages: { total: number; user: number; assistant: number; toolResults: number; toolCalls: number };
  tokens: UsageTotals;
  costs: Array<[string, CostBucket]>;
  branchTurns: number;
  branchInput: number;
  branchCacheRead: number;
  branchCacheWrite: number;
  branchCost: number;
  rates: number[];
  lastRate: number | null;
  peakRate: number | null;
  turnRate: number | null;
};

const finite = (value: unknown): number => typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0;
function usageOf(entry: SessionEntry): { usage?: unknown; key?: string } | undefined {
  if (entry.type === "usage") return { usage: entry.usage, key: `${entry.provider}/${entry.model}` };
  if (entry.type === "compaction" || entry.type === "branch_summary") {
    return entry.usage ? { usage: entry.usage, key: "Tools/summaries" } : undefined;
  }
  if (entry.type !== "message") return undefined;
  const message = entry.message;
  if (message.role === "assistant") {
    const model = message.responseModel ?? message.model;
    return message.usage ? { usage: message.usage, key: `${message.provider}/${model}` } : undefined;
  }
  if (message.role === "toolResult" && message.usage) return { usage: message.usage, key: "Tools/summaries" };
  return undefined;
}

export function collectUsage(ctx: ExtensionContext, timing: UsageTiming): UsageSnapshot {
  const entries = ctx.sessionManager.getEntries();
  const branch = ctx.sessionManager.getBranch();
  const totals: UsageTotals = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, cost: 0 };
  const costs = new Map<string, CostBucket>();
  const messages = { total: 0, user: 0, assistant: 0, toolResults: 0, toolCalls: 0 };
  for (const entry of entries) {
    if (entry.type === "message") {
      messages.total++;
      if (entry.message.role === "user") messages.user++;
      else if (entry.message.role === "assistant") {
        messages.assistant++;
        if (Array.isArray(entry.message.content)) messages.toolCalls += entry.message.content.filter(part => part.type === "toolCall").length;
      } else if (entry.message.role === "toolResult") messages.toolResults++;
    }
    const attributed = usageOf(entry);
    if (!attributed?.usage || !attributed.key) continue;
    const value = attributed.usage as Record<string, unknown>;
    const cost = value.cost && typeof value.cost === "object" ? (value.cost as Record<string, unknown>).total : 0;
    const amounts = {
      input: finite(value.input), output: finite(value.output),
      cacheRead: finite(value.cacheRead), cacheWrite: finite(value.cacheWrite), cost: finite(cost),
    };
    for (const key of Object.keys(totals) as Array<keyof UsageTotals>) totals[key] += amounts[key];
    const bucket = costs.get(attributed.key) ?? { cost: 0, tokens: 0 };
    bucket.cost += amounts.cost;
    bucket.tokens += amounts.input + amounts.output + amounts.cacheRead + amounts.cacheWrite;
    costs.set(attributed.key, bucket);
  }

  let branchTurns = 0, branchInput = 0, branchCacheRead = 0, branchCacheWrite = 0, branchCost = 0;
  const rates: number[] = [];
  let turnOutput = 0, turnDuration = 0;
  for (const entry of branch) {
    const attributed = usageOf(entry);
    if (attributed?.usage) {
      const value = attributed.usage as Record<string, unknown>;
      branchInput += finite(value.input);
      branchCacheRead += finite(value.cacheRead);
      branchCacheWrite += finite(value.cacheWrite);
      const cost = value.cost && typeof value.cost === "object" ? (value.cost as Record<string, unknown>).total : 0;
      branchCost += finite(cost);
    }
    if (entry.type !== "message") continue;
    const message = entry.message;
    if (message.role === "user") { branchTurns++; turnOutput = 0; turnDuration = 0; continue; }
    if (message.role !== "assistant" || message.stopReason === "error" || message.stopReason === "aborted" || message.stopReason === "deferred") continue;
    const output = finite(message.usage?.output);
    const ms = finite(message.durationMs);
    if (output >= 32 && ms >= 300) {
      const rate = output / (ms / 1000);
      rates.push(rate);
      turnOutput += output;
      turnDuration += ms;
    }
  }
  const model = ctx.model;
  const usage = ctx.getContextUsage();
  const modelWindow = model?.contextWindow;
  const needsEstimate = usage?.tokens == null || !Number.isFinite(usage.tokens);
  const resolvedContext = resolveContextTokens(
    usage,
    needsEstimate ? ctx.sessionManager.buildContextEntries() : [],
    modelWindow,
  );
  const contextWindow = usage?.contextWindow ?? modelWindow;
  const context = contextWindow !== undefined
    ? { tokens: resolvedContext.tokens, window: contextWindow, percent: resolvedContext.percent }
    : undefined;
  return {
    name: ctx.sessionManager.getSessionName(), file: ctx.sessionManager.getSessionFile(), id: ctx.sessionManager.getSessionId(),
    model: model?.id || model?.name || "no model", thinking: ctx.thinkingLevel ?? "—", idle: ctx.isIdle(),
    context, composition: timing.composition ?? [],
    turnStartedAt: timing.turnStartedAt, lastTurnMs: timing.lastTurnMs,
    messages, tokens: totals, costs: [...costs].filter(([, x]) => x.cost > 0 || x.tokens > 0).sort((a, b) => b[1].cost - a[1].cost),
    branchTurns, branchInput, branchCacheRead, branchCacheWrite, branchCost,
    rates: rates.slice(-24), lastRate: rates.at(-1) ?? null, peakRate: rates.length ? rates.reduce((peak, value) => Math.max(peak, value), 0) : null,
    turnRate: turnDuration ? turnOutput / (turnDuration / 1000) : null,
  };
}

