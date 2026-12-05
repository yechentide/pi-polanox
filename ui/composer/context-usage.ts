import {
  estimateTokens,
  sessionEntryToContextMessages,
  type ExtensionAPI,
  type ExtensionContext,
  type SessionEntry,
} from "@earendil-works/pi-coding-agent";

export type ContextComposition = { id: string; tokens: number }[];

const compositionCache = new WeakMap<object, { key: string; value: ContextComposition }>();

/** Drop a cached breakdown after the active transcript changes. */
export function invalidateContextComposition(ctx: Pick<ExtensionContext, "sessionManager">): void {
  compositionCache.delete(ctx.sessionManager);
}

/** Best-effort category estimates used only to color the composer occupancy bar. */
export function estimateContextComposition(
  ctx: Pick<ExtensionContext, "getSystemPrompt" | "sessionManager">,
  pi: ExtensionAPI,
): ContextComposition {
  const estimates = new Map<string, number>([
    ["system-prompt", 0], ["skills", 0], ["tools", 0], ["user-messages", 0],
    ["assistant-messages", 0], ["tool-calls", 0], ["tool-output", 0],
  ]);
  const add = (id: string, text: string): void => {
    estimates.set(id, (estimates.get(id) ?? 0) + Math.ceil(text.length / 4));
  };

  let activeNames: string[] = [];
  try { activeNames = pi.getActiveTools(); } catch { /* Leave the tool category empty when unavailable. */ }
  const session = ctx.sessionManager;
  const key = `${session.getSessionId()}:${session.getLeafId() ?? ""}:${activeNames.join(",")}`;
  const cached = compositionCache.get(session);
  if (cached?.key === key) return cached.value;

  let prompt = "";
  try { prompt = ctx.getSystemPrompt(); } catch { /* Keep the category empty if Pi cannot provide the prompt. */ }
  const skillsPattern = /<skills(?:\s[^>]*)?>([\s\S]*?)<\/skills>/gi;
  prompt = prompt.replace(skillsPattern, (section, body: string) => {
    add("skills", body);
    return "";
  });
  add("system-prompt", prompt);

  try {
    const active = new Set(activeNames);
    const tools = pi.getAllTools().filter((tool) => active.has(tool.name))
      .map(({ name, description, parameters }) => ({ name, description, parameters }));
    add("tools", JSON.stringify(tools));
  } catch { /* Tools may be unavailable in a non-interactive host. */ }

  try {
    for (const entry of ctx.sessionManager.buildContextEntries()) {
      for (const message of sessionEntryToContextMessages(entry)) {
        if (message.role === "user") {
          estimates.set("user-messages", (estimates.get("user-messages") ?? 0) + estimateTokens(message));
        } else if (message.role === "toolResult") {
          estimates.set("tool-output", (estimates.get("tool-output") ?? 0) + estimateTokens(message));
        } else if (message.role === "assistant") {
          for (const block of message.content) {
            if (block.type === "toolCall") add("tool-calls", JSON.stringify(block));
            else if (block.type === "text" || block.type === "thinking") add("assistant-messages", JSON.stringify(block));
          }
        }
      }
    }
  } catch { /* Keep any categories that could still be estimated. */ }

  const value = [...estimates].map(([id, tokens]) => ({ id, tokens })).filter((category) => category.tokens > 0);
  compositionCache.set(session, { key, value });
  return value;
}

export function estimateContextTokensFromEntries(entries: readonly SessionEntry[]): number {
  let tokens = 0;
  for (const entry of entries) {
    for (const message of sessionEntryToContextMessages(entry)) {
      tokens += estimateTokens(message);
    }
  }
  return tokens;
}

export function resolveContextTokens(
  usage: { tokens: number | null; percent: number | null; contextWindow: number } | undefined,
  contextEntries: readonly SessionEntry[],
  modelWindow?: number,
): { tokens: number | null; percent: number | null } {
  if (usage?.tokens != null && Number.isFinite(usage.tokens)) {
    return { tokens: usage.tokens, percent: usage.percent };
  }
  const tokens = estimateContextTokensFromEntries(contextEntries);
  const window = usage?.contextWindow || modelWindow;
  if (!window || window <= 0) return { tokens, percent: null };
  return { tokens, percent: (tokens / window) * 100 };
}

type UsageSnapshot = ReturnType<typeof resolveContextTokens>;

export class ContextUsageCache {
  private cached?: { key: string; value: UsageSnapshot };

  reset(): void { this.cached = undefined; }

  get(ctx: Pick<ExtensionContext, "model" | "sessionManager" | "getContextUsage">): UsageSnapshot {
    const model = ctx.model;
    const session = ctx.sessionManager;
    const modelWindow = model?.contextWindow;
    const sessionId = session.getSessionId(), leaf = session.getLeafId();
    // Virtual models can route to different physical limits without changing the selected model.
    const key = model?.api !== "pi-virtual"
      ? JSON.stringify([sessionId, leaf, model?.provider, model?.id, model?.api, modelWindow]) : undefined;
    if (key !== undefined && this.cached?.key === key) return this.cached.value;
    try {
      const usage = ctx.getContextUsage();
      const estimated = usage?.tokens == null || !Number.isFinite(usage.tokens);
      const value = resolveContextTokens(usage, estimated ? session.buildContextEntries() : [], modelWindow);
      if (key !== undefined && (usage !== undefined || !modelWindow || modelWindow <= 0)) this.cached = { key, value };
      return value;
    } catch {
      this.reset();
      return { tokens: null, percent: null };
    }
  }
}

