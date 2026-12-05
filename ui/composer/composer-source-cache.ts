import { basename } from "node:path";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import type { ComposerSource } from "./composer-editor.ts";
import { ContextUsageCache } from "./context-usage-cache.ts";
import { estimateContextComposition } from "./context-usage.ts";
import { enabledMcpCount } from "./mcp-count.ts";
import { sessionCost } from "./session-cost.ts";

type ComposerStatus = {
  branch: string | null;
  skillCount: number;
  compacting: boolean;
  compactionBlinkOn: boolean;
};

/** Cache expensive metadata independently of editor rendering and lifecycle wiring. */
export class ComposerSourceCache {
  private readonly contextUsage = new ContextUsageCache();
  private cachedCost: { key: string; value: number | null } | undefined;
  private cachedMcpCount: { key: string; value: number; checkedAt: number } | undefined;

  constructor(private readonly pi: ExtensionAPI) {}

  invalidateContextUsageCache(): void {
    this.contextUsage.reset();
  }

  invalidateMcp(): void {
    this.cachedMcpCount = undefined;
  }

  private getEnabledMcpCount(ctx: ExtensionContext): number {
    const trusted = ctx.isProjectTrusted();
    const key = `${ctx.cwd}:${trusted}`;
    const now = Date.now();
    if (this.cachedMcpCount?.key === key && now - this.cachedMcpCount.checkedAt < 5000) return this.cachedMcpCount.value;
    const value = enabledMcpCount(this.pi, ctx.cwd, trusted);
    this.cachedMcpCount = { key, value, checkedAt: now };
    return value;
  }

  read(current: ExtensionContext, status: ComposerStatus): ComposerSource {
    const { branch, skillCount, compacting, compactionBlinkOn } = status;
    const usage = this.contextUsage.get(current);
    const mcpCount = this.getEnabledMcpCount(current);
    const sessionId = current.sessionManager.getSessionId();
    const leafId = current.sessionManager.getLeafId() ?? "";
    const costKey = `${sessionId}:${leafId}`;
    if (this.cachedCost?.key !== costKey) {
      try {
        this.cachedCost = { key: costKey, value: sessionCost(current.sessionManager.getBranch()) };
      } catch {
        this.cachedCost = { key: costKey, value: null };
      }
    }
    const cost = this.cachedCost?.value ?? null;
    const costLabel = cost === null ? undefined : `$${cost.toFixed(3)}`;
    return {
      project: basename(current.cwd) || current.cwd,
      branch,
      model: current.model,
      thinking: current.thinkingLevel,
      theme: current.ui.theme,
      context: {
        percent: usage.percent,
        cost: costLabel,
        skills: skillCount,
        mcp: mcpCount,
        composition: estimateContextComposition(current, this.pi),
        compacting,
        compactionBlinkOn,
      },
    };
  }
}
