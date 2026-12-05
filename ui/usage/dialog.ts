import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Text, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";
import { collectUsage, type UsageTiming } from "./snapshot.ts";
import { buildUsageBody } from "./body.ts";

export type { UsageTiming } from "./snapshot.ts";

export function showUsage(
  ctx: ExtensionContext,
  timing: UsageTiming = {},
  onCloseReady?: (close: (() => void) | undefined) => void,
): Promise<void> {
  const data = collectUsage(ctx, timing);
  return ctx.ui.custom<void>((tui, theme, keybindings, done) => {
    onCloseReady?.(() => done());
    const border = (text: string) => theme.fg("accent", text);
    let offset = 0;
    let cachedWidth = -1;
    let cachedLines: string[] = [];
    const invalidate = () => { cachedWidth = -1; cachedLines = []; };

    return {
      render(width: number): string[] {
        if (width <= 0) return [];
        if (cachedWidth !== width) {
          cachedWidth = width;
          const innerWidth = Math.max(1, width - 4);
          const rows = new Text(buildUsageBody(data, theme, innerWidth).join("\n"), 0, 0).render(innerWidth);
          const maxHeight = Math.max(6, Math.min(tui.terminal.rows - 2, Math.floor(tui.terminal.rows * 0.82)));
          const bodyHeight = Math.max(1, maxHeight - 5);
          offset = Math.min(offset, Math.max(0, rows.length - bodyHeight));
          const top = border(`╭${"─".repeat(Math.max(0, width - 2))}╮`);
          const rule = border(`├${"─".repeat(Math.max(0, width - 2))}┤`);
          const bottom = border(`╰${"─".repeat(Math.max(0, width - 2))}╯`);
          const framed = (row: string): string => {
            const clipped = truncateToWidth(row, innerWidth, "…");
            return `${border("│")} ${clipped}${" ".repeat(Math.max(0, innerWidth - visibleWidth(clipped)))} ${border("│")}`;
          };
          const title = framed(theme.bold(theme.fg("accent", "Usage")));
          const footer = framed(theme.fg("dim", "↑/↓ or PgUp/PgDn to scroll · Esc to close"));
          const visible = rows.slice(offset, offset + bodyHeight).map(framed);
          while (visible.length < bodyHeight) visible.push(framed(""));
          cachedLines = [top, title, rule, ...visible, footer, bottom];
        }
        return cachedLines;
      },
      handleInput(data: string): void {
        if (keybindings.matches(data, "tui.select.cancel")) { done(); return; }
        const page = Math.max(1, Math.floor(tui.terminal.rows * 0.6));
        if (keybindings.matches(data, "tui.editor.cursorUp")) offset = Math.max(0, offset - 1);
        else if (keybindings.matches(data, "tui.editor.cursorDown")) offset += 1;
        else if (keybindings.matches(data, "tui.editor.pageUp")) offset = Math.max(0, offset - page);
        else if (keybindings.matches(data, "tui.editor.pageDown")) offset += page;
        else return;
        invalidate();
        tui.requestRender();
      },
      invalidate,
    };
  }, {
    overlay: true,
    overlayOptions: { anchor: "center", width: "85%", maxHeight: "82%", margin: 1 },
  }).then(() => undefined).finally(() => onCloseReady?.(undefined));
}

