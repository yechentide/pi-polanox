import type { Theme } from "@earendil-works/pi-coding-agent";
import { truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";
import { CONTEXT_CATEGORY_COLORS, CONTEXT_CATEGORY_LABELS } from "../composer/context-colors.ts";
import { renderContextUsageBar } from "../composer/context-bar.ts";
import type { UsageSnapshot } from "./snapshot.ts";

const format = (value: number): string => Math.round(value).toLocaleString("en-US");
const compact = (value: number | null): string => {
  if (value === null || !Number.isFinite(value)) return "—";
  const n = Math.max(0, Math.round(value));
  if (n < 1000) return String(n);
  if (Math.round(n / 1000) < 1000) {
    const k = n / 1000;
    return `${k >= 100 ? Math.round(k) : Math.round(k * 10) / 10}k`;
  }
  if (n >= 1e15) return n.toExponential(1);
  const unit = n >= 1e12 ? 1e12 : n >= 1e9 ? 1e9 : 1e6;
  const amount = n / unit;
  return `${amount >= 100 ? Math.round(amount) : Math.round(amount * 10) / 10}${unit === 1e12 ? "T" : unit === 1e9 ? "B" : "M"}`;
};
const duration = (ms: number): string => {
  const total = Math.max(0, Math.floor(ms / 1000));
  if (total < 60) return `${total}s`;
  if (total < 3600) return `${Math.floor(total / 60)}m ${total % 60}s`;
  return `${Math.floor(total / 3600)}h ${Math.floor(total % 3600 / 60)}m`;
};
function rate(value: number | null): string { return value === null ? "—" : `${value < 100 ? value.toFixed(1) : compact(value)} tok/s`; }

export function buildUsageBody(data: UsageSnapshot, theme: Theme, width: number): string[] {
  const dim = (label: string) => theme.fg("dim", label);
  const section = (label: string) => theme.bold(theme.fg("accent", label));
  const border = (text: string) => theme.fg("accent", text);
  const promptTokens = data.tokens.input + data.tokens.cacheRead + data.tokens.cacheWrite;
  const branchPromptTokens = data.branchInput + data.branchCacheRead + data.branchCacheWrite;
  const cacheHit = branchPromptTokens > 0 ? data.branchCacheRead / branchPromptTokens : null;
  const separatorWidth = 3;
  const columnWidth = Math.max(1, Math.floor((width - separatorWidth) / 2));
  const twoColumn = (left: string, right: string): string => {
    const l = truncateToWidth(left, columnWidth, "…");
    const r = truncateToWidth(right, columnWidth, "…");
    return `${l}${" ".repeat(Math.max(0, columnWidth - visibleWidth(l)))}${dim(" │ ")}${r}`;
  };
  const legendItem = (index: number): string => {
    const item = CONTEXT_CATEGORY_LABELS[index]!;
    return `${theme.fg(CONTEXT_CATEGORY_COLORS[item.id], "▰")} ${item.label}`;
  };
  const time = data.idle
    ? data.lastTurnMs == null ? "" : `last ${duration(data.lastTurnMs)}`
    : data.turnStartedAt === undefined ? "" : duration(Date.now() - data.turnStartedAt);
  const statusLeft = theme.fg("muted", `${data.branchTurns} ${data.branchTurns === 1 ? "turn" : "turns"}`);
  const statusMiddle = time ? theme.fg(data.idle ? "dim" : "warning", time) : "";
  const statusRight = theme.fg("text", `$${data.branchCost.toFixed(2)}`);
  const statusLine = (() => {
    const left = visibleWidth(statusLeft), middle = visibleWidth(statusMiddle), right = visibleWidth(statusRight);
    if (!statusMiddle) return `${statusLeft}${" ".repeat(Math.max(1, width - left - right))}${statusRight}`;
    const minStart = left + 1, maxStart = width - right - 1 - middle;
    if (maxStart < minStart) return `${statusLeft} ${statusMiddle} ${statusRight}`;
    const start = Math.max(minStart, Math.min(Math.floor((width - middle) / 2), maxStart));
    return `${statusLeft}${" ".repeat(start - left)}${statusMiddle}${" ".repeat(Math.max(1, width - right - start - middle))}${statusRight}`;
  })();
  const name = data.name || "Session";
  const identity = `${theme.fg(data.name ? "accent" : "mdHeading", name)}${" ".repeat(Math.max(1, width - visibleWidth(name) - 8))}${dim(data.id.slice(0, 8) || "—")}`;
  const model = `${theme.fg("text", data.model)}${" ".repeat(Math.max(1, width - visibleWidth(data.model) - visibleWidth(data.thinking)))}${dim(data.thinking)}`;
  const context = data.context;
  const contextLabel = context
    ? `${context.percent === null ? "—%" : `${Math.round(context.percent)}%`}  ${context.tokens === null ? "—" : `~${compact(context.tokens)}`}/${compact(context.window)}`
    : "—%  —/—";
  const contextBar = renderContextUsageBar(width, context?.percent, data.composition, theme);
  const bars = "▁▂▃▄▅▆▇█";
  const rates = data.rates.slice(-Math.max(1, Math.min(24, columnWidth)));
  const maxRate = Math.max(0, ...rates);
  const spark = rates.length ? rates.map(value => bars[Math.min(7, Math.max(0, Math.ceil(value / (maxRate || 1) * 8) - 1))]).join("") : "—";
  const cachePercent = cacheHit === null ? "—% hit" : `${(cacheHit * 100).toFixed(1)}% hit`;
  const cacheFill = cacheHit === null ? 0 : Math.round(cacheHit * columnWidth);
  const cacheBar = theme.fg("accent", "━".repeat(cacheFill)) + dim("━".repeat(Math.max(0, columnWidth - cacheFill)));
  return [
    statusLine,
    identity,
    model,
    "",
    `${section("CONTEXT")}${" ".repeat(Math.max(1, width - 9 - visibleWidth(contextLabel)))}${dim(contextLabel)}`,
    contextBar,
    twoColumn(legendItem(0), legendItem(1)),
    twoColumn(legendItem(2), legendItem(3)),
    twoColumn(legendItem(4), legendItem(5)),
    twoColumn(legendItem(6), ""),
    "",
    twoColumn(section("SPEED"), section("CACHE")),
    twoColumn(rate(data.lastRate), cachePercent),
    twoColumn(theme.fg("accent", spark), cacheBar),
    twoColumn(`${dim("avg")} ${rate(data.turnRate)}`, `${dim("read")} ${compact(data.branchCacheRead)}`),
    twoColumn(`${dim("peak")} ${rate(data.peakRate)}`, `${dim("new")} ${compact(data.branchInput + data.branchCacheWrite)}`),
    "",
    border("─".repeat(Math.max(1, width))),
    section("Session Details"),
    `${dim("File:")} ${data.file ?? "In-memory"}`,
    `${dim("ID:")} ${data.id}`,
    "",
    section("Messages"),
    `${dim("Total:")} ${format(data.messages.total)}  ·  ${dim("User:")} ${format(data.messages.user)}  ·  ${dim("Assistant:")} ${format(data.messages.assistant)}`,
    `${dim("Tools:")} ${format(data.messages.toolCalls)} calls, ${format(data.messages.toolResults)} results`,
    "",
    section("Tokens · full session"),
    `${dim("Input:")} ${format(promptTokens)}`,
    `  ${dim("Cached:")} ${format(data.tokens.cacheRead)}${promptTokens > 0 ? ` (${((data.tokens.cacheRead / promptTokens) * 100).toFixed(1)}%)` : ""}`,
    `  ${dim("Uncached:")} ${format(data.tokens.input + data.tokens.cacheWrite)}`,
    `${dim("Output:")} ${format(data.tokens.output)}`,
    `${dim("Total:")} ${format(promptTokens + data.tokens.output)}`,
    "",
    section("Cost (All branches)"),
    `${dim("Total:")} $${data.tokens.cost.toFixed(3)}`,
    ...data.costs.map(([key, value]) => `  ${dim(`${key}:`)} $${value.cost.toFixed(3)} (${format(value.tokens)} tokens)`),
  ];
}
