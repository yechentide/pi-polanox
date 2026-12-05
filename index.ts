import { VERSION, type ExtensionAPI, type ExtensionContext } from "@earendil-works/pi-coding-agent";
import type { TUI } from "@earendil-works/pi-tui";
import { installExitCommand } from "./commands/exit.ts";
import { installDiff } from "./ui/tools/diff.ts";
import { installToolStyle } from "./ui/tools/tool-style.ts";
import { ChatSurface, findChatContainer, layoutRootOf } from "./ui/tools/chat-surface.ts";
import { ToolGroups } from "./ui/tools/tool-groups.ts";
import { ComposerSourceCache } from "./ui/composer/composer-source-cache.ts";
import { createComposerInstaller } from "./ui/composer/install-composer.ts";
import { installImagePlaceholders } from "./ui/composer/image-placeholders.ts";
import { setIndicatorActive } from "./ui/composer/indicator.ts";
import { PolanoxFooter } from "./ui/footer/polanox-footer.ts";
import { PolanoxHeader } from "./ui/header/polanox-header.ts";
import { estimateContextComposition, invalidateContextComposition } from "./ui/composer/context-usage.ts";

/** Polanox UI extension. */
export default function (pi: ExtensionAPI) {
  installExitCommand(pi);
  let turnStartedAt: number | undefined;
  let lastTurnMs: number | null = null;
  installDiff(pi);
  installToolStyle(pi);

  let currentContext: ExtensionContext | undefined;
  const composerSource = new ComposerSourceCache(pi);
  const imagePlaceholders = installImagePlaceholders(pi);
  let branch: string | null = null;
  let skillCount = 0;
  let branchTimer: ReturnType<typeof setInterval> | undefined;
  let activeTui: TUI | undefined;
  let compacting = false;
  let compactionBlinkOn = false;
  let compactionTimer: ReturnType<typeof setInterval> | undefined;
  let chatSurface: ChatSurface | undefined;
  let toolGroups: ToolGroups | undefined;
  const mountToolGroups = (): void => {
    const chat = findChatContainer(layoutRootOf(activeTui));
    if (chatSurface?.container !== chat) {
      chatSurface?.dispose();
      chatSurface = undefined;
    }
    if (!chat || chatSurface) return;
    try {
      toolGroups ??= new ToolGroups(() => currentContext?.ui.theme);
      chatSurface = new ChatSurface(chat, toolGroups);
    } catch {
      // Keep Pi's native chat rendering if this host's chat tree is incompatible.
    }
  };
  const scheduleToolGroups = (): void => queueMicrotask(mountToolGroups);
  const setCompacting = (active: boolean): void => {
    if (compacting === active) return;
    compacting = active;
    if (active) {
      compactionBlinkOn = false;
      compactionTimer = setInterval(() => {
        compactionBlinkOn = !compactionBlinkOn;
        activeTui?.requestRender();
      }, 250);
      compactionTimer.unref?.();
    } else {
      clearInterval(compactionTimer);
      compactionTimer = undefined;
      compactionBlinkOn = false;
    }
    activeTui?.requestRender();
  };

  const refreshBranch = async (cwd: string): Promise<void> => {
    try {
      const result = await pi.exec("git", ["-C", cwd, "branch", "--show-current"], { timeout: 2000 });
      const next = result.code === 0 ? result.stdout.trim() || null : null;
      if (next !== branch) {
        branch = next;
        activeTui?.requestRender();
      }
    } catch {
      branch = null;
    }
  };

  const refreshSkillCount = (): void => {
    try {
      const paths = new Set(pi.getCommands()
        .filter((command) => command.source === "skill")
        .map((command) => command.sourceInfo?.path)
        .filter((path): path is string => typeof path === "string"));
      skillCount = paths.size;
    } catch {
      // Keep the last discovered count if the host catalog is temporarily unavailable.
    }
  };

  const installComposer = createComposerInstaller({
    getContext: () => currentContext,
    getSource: (ctx) => composerSource.read(ctx, { branch, skillCount, compacting, compactionBlinkOn }),
    getTiming: () => ({ turnStartedAt, lastTurnMs }),
    getComposition: (ctx) => estimateContextComposition(ctx, pi),
    onMount: (tui) => {
      activeTui = tui;
      scheduleToolGroups();
    },
    attachEditor: (editor) => imagePlaceholders.attachEditor(editor),
  });

  pi.on("before_agent_start", (event) => {
    const skills = event.systemPromptOptions?.skills;
    if (skills) skillCount = new Set(skills.map((skill) => skill.filePath)).size;
    else refreshSkillCount();
  });

  pi.on("session_before_compact", (_event, ctx) => {
    currentContext = ctx;
    invalidateContextComposition(ctx);
    setCompacting(true);
  });
  pi.on("session_compact", (_event, ctx) => {
    currentContext = ctx;
    invalidateContextComposition(ctx);
    composerSource.invalidateContextUsageCache();
    setCompacting(false);
  });
  pi.on("session_compact_failed", (_event, ctx) => {
    currentContext = ctx;
    composerSource.invalidateContextUsageCache();
    setCompacting(false);
  });

  pi.on("mcp_servers_change", () => {
    composerSource.invalidateMcp();
    activeTui?.requestRender();
  });
  pi.on("model_select", (_event, ctx) => invalidateContextComposition(ctx));
  pi.on("message_start", (_event, ctx) => {
    invalidateContextComposition(ctx);
    scheduleToolGroups();
  });
  pi.on("message_end", (_event, ctx) => {
    invalidateContextComposition(ctx);
    scheduleToolGroups();
  });
  pi.on("tool_execution_end", (_event, ctx) => {
    invalidateContextComposition(ctx);
    scheduleToolGroups();
  });

  pi.on("agent_start", (_event, ctx) => {
    currentContext = ctx;
    invalidateContextComposition(ctx);
    turnStartedAt ??= Date.now();
    setIndicatorActive(true);
    activeTui?.requestRender();
    scheduleToolGroups();
  });
  pi.on("agent_end", (_event, ctx) => {
    currentContext = ctx;
    invalidateContextComposition(ctx);
    if (turnStartedAt !== undefined) lastTurnMs = Math.max(0, Date.now() - turnStartedAt);
    turnStartedAt = undefined;
    setIndicatorActive(false);
    activeTui?.requestRender();
    scheduleToolGroups();
  });

  pi.on("session_start", (_event, ctx) => {
    currentContext = ctx;
    invalidateContextComposition(ctx);
    setCompacting(false);
    turnStartedAt = undefined;
    lastTurnMs = null;
    refreshSkillCount();
    clearInterval(branchTimer);
    branch = null;
    if (ctx.mode !== "tui") return;

    void refreshBranch(ctx.cwd);
    branchTimer = setInterval(() => void refreshBranch(ctx.cwd), 5000);
    branchTimer.unref?.();

    ctx.ui.setHeader((_tui, theme) => new PolanoxHeader(() => currentContext ?? ctx, VERSION, theme));
    ctx.ui.setFooter(() => new PolanoxFooter());
    installComposer(ctx);
  });

  pi.on("session_shutdown", () => {
    setCompacting(false);
    clearInterval(branchTimer);
    branchTimer = undefined;
    chatSurface?.dispose();
    chatSurface = undefined;
    toolGroups = undefined;
    imagePlaceholders.dispose();
    activeTui = undefined;
  });
}
