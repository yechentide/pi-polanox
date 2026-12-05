import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { resolveContextTokens } from "./context-usage.ts";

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
