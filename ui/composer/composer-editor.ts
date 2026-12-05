import { CustomEditor, type KeybindingsManager, type Theme } from "@earendil-works/pi-coding-agent";
import {
  truncateToWidth,
  visibleWidth,
  type EditorTheme,
  type TUI,
  type TuiMouseEvent,
  type TuiMouseEventResult,
  matchesKey,
} from "@earendil-works/pi-tui";
import { modelStatusLabel } from "./layout.ts";
import { composerLabels, metadataSeparator } from "./composer-labels.ts";
import { frameComposerLines, inscribedBorder, padComposerFrame } from "./composer-frame.ts";
import { paintImageTokenAtCaretLines } from "./image-caret.ts";
import { renderContextUsageBar } from "./context-bar.ts";
import { scrollComposerByLines } from "./composer-scroll.ts";
import { indicatorTick, isIndicatorActive } from "./indicator.ts";
import type { ContextComposition } from "./context-usage.ts";

export const COMPOSER_PADDING_X = 1;

export type ComposerSource = {
  project: string;
  branch: string | null;
  model: { id?: string; name?: string } | undefined;
  thinking?: string;
  theme: Theme;
  context?: {
    percent: number | null;
    cost?: string;
    skills: number;
    mcp: number;
    composition: ContextComposition;
    compacting: boolean;
    compactionBlinkOn: boolean;
  };
};

type WorkingStatusIndicatorParameter = Parameters<CustomEditor["setWorkingStatusIndicator"]>[0];

export class ComposerEditor extends CustomEditor {
  private readonly source: () => ComposerSource;
  private statusIndicator: WorkingStatusIndicatorParameter;
  private contextBarRange?: { start: number; end: number };
  onContextClick?: () => void;
  onDialogOutsideClick?: () => boolean;
  private copyPending = false;
  onCopyAll?: (text: string) => Promise<boolean>;

  constructor(
    tui: TUI,
    theme: EditorTheme,
    keybindings: KeybindingsManager,
    source: () => ComposerSource,
    options?: ConstructorParameters<typeof CustomEditor>[3],
  ) {
    super(tui, theme, keybindings, options);
    this.source = source;
  }

  override handleInput(data: string): void {
    if (matchesKey(data, "ctrl+a") && this.getText().length > 0 && this.onCopyAll && !this.copyPending) {
      const buffer = this.getText();
      const text = this.getExpandedText();
      this.copyPending = true;
      void this.onCopyAll(text).then((copied) => {
        if (copied && this.getText() === buffer) this.setText("");
      }).finally(() => { this.copyPending = false; });
      return;
    }
    super.handleInput(data);
  }

  override setWorkingStatusIndicator(indicator: WorkingStatusIndicatorParameter): void {
    this.statusIndicator = indicator;
    super.setWorkingStatusIndicator(indicator);
  }

  handleMouse(event: TuiMouseEvent): TuiMouseEventResult | undefined {
    if (event.type === "click" && event.button === "left" && this.onDialogOutsideClick?.()) {
      return { handled: true, focus: true };
    }
    const bar = this.contextBarRange;
    if (event.type === "click" && event.button === "left" && event.y === 0
      && bar && event.x >= bar.start && event.x < bar.end && this.onContextClick) {
      this.onContextClick();
      return { handled: true, focus: true };
    }
    if (event.type === "wheel") {
      if (scrollComposerByLines(this, event.wheelDelta ?? 0)) return { handled: true, focus: true };
      return undefined;
    }
    return super.handleMouse(event);
  }

  protected renderTopBorder(width: number, hiddenLineCount: number): string {
    if (width <= 2) return super.renderTopBorder(width, hiddenLineCount);
    const src = this.source();
    const phase = src.context?.compacting ? undefined : this.wavePhase();
    return this.paintTopBorder(width, src, phase);
  }

  private wavePhase(): number | undefined {
    const indicator = this.statusIndicator;
    if (!this.embedWorkingStatus || !isIndicatorActive() || indicator?.kind !== "working") return undefined;
    // Pi's Loader schedules redraws only when it has multiple frames to cycle through.
    const frames: unknown = Reflect.get(indicator, "frames");
    return Array.isArray(frames) && frames.length > 1 ? indicatorTick() : undefined;
  }

  private paintTopBorder(width: number, src: ComposerSource, phase?: number): string {
    const paint = (text: string) => this.borderColor(text);
    const context = src.context;
    const count = (value: number): string => String(Math.min(999, Math.max(0, Math.floor(value))));
    const percent = context?.percent;
    const slot = `${src.theme.fg("muted", count(context?.skills ?? 0))}${src.theme.fg("dim", "/")}${src.theme.fg("muted", count(context?.mcp ?? 0))}`;
    const right = `${context?.cost ? `${src.theme.fg("text", context.cost)}${metadataSeparator(src.theme, "dim")}` : ""}${slot}`;
    const innerWidth = Math.max(0, width - 4);
    const barWidth = Math.max(0, innerWidth - visibleWidth(right) - 1);
    this.contextBarRange = { start: 2, end: 2 + barWidth };
    const bar = renderContextUsageBar(
      barWidth, percent, context?.composition ?? [], src.theme, phase,
      context?.compacting, context?.compactionBlinkOn,
    );
    const content = `${bar} ${right}`;
    const clipped = truncateToWidth(content, innerWidth, "…");
    return `${paint("┌")} ${clipped}${" ".repeat(Math.max(0, innerWidth - visibleWidth(clipped)))} ${paint("┐")}`;
  }

  protected renderBottomBorder(width: number, hiddenLineCount: number): string {
    const src = this.source();
    const more = hiddenLineCount > 0 ? this.borderColor(` ↓ ${hiddenLineCount} more `) : "";
    const { left, right } = composerLabels(
      {
        project: src.project,
        branch: src.branch,
        model: modelStatusLabel(src.model),
        thinking: src.thinking,
      },
      src.theme,
      width,
    );
    return inscribedBorder(`${more}${left}`, right, width, (text) => this.borderColor(text), "└", "┘");
  }

  render(width: number): string[] {
    const paint = (text: string) => this.borderColor(text);
    const raw = super.render(width);
    const tokenObject = paintImageTokenAtCaretLines(raw);
    return padComposerFrame(
      frameComposerLines(tokenObject, {
        width,
        paint,
      }),
      width,
      paint,
    );
  }
}
