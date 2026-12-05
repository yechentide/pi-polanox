import { basename } from "node:path";
import type { ExtensionContext, Theme } from "@earendil-works/pi-coding-agent";
import {
  backgroundAnsi,
  foregroundAnsi,
  rgbColor,
  truncateToWidth,
  visibleWidth,
  type Component,
} from "@earendil-works/pi-tui";

const CORAL = rgbColor(228, 138, 122);
const BLUE = rgbColor(79, 142, 179);
const YELLOW = rgbColor(234, 182, 93);
const RESET = "\x1b[0m";
const LOGO_CELLS = 4;
const PI_COLORS = [
  ["coral", "coral", "coral", null],
  ["blue", null, "coral", null],
  ["blue", "blue", null, "yellow"],
  ["blue", null, null, "yellow"],
] as const;
const COLORS = { coral: CORAL, blue: BLUE, yellow: YELLOW };

function clean(text: string): string {
  return text.replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, "");
}

function logoLines(theme: Theme): [string, string] {
  const mode = theme.getColorMode();
  const lines: string[] = [];
  for (let row = 0; row < 4; row += 2) {
    let line = "";
    for (let column = 0; column < 4; column++) {
      const top = PI_COLORS[row]?.[column] ?? null;
      const bottom = PI_COLORS[row + 1]?.[column] ?? null;
      if (!top && !bottom) line += " ";
      else if (top && bottom) line += top === bottom
        ? `${foregroundAnsi(COLORS[top], mode)}█${RESET}`
        : `${foregroundAnsi(COLORS[top], mode)}${backgroundAnsi(COLORS[bottom], mode)}▀${RESET}`;
      else {
        const color = top ?? bottom!;
        line += `${foregroundAnsi(COLORS[color], mode)}${top ? "▀" : "▄"}${RESET}`;
      }
    }
    lines.push(line);
  }
  return [lines[0] ?? "", lines[1] ?? ""];
}

function fitLine(text: string, width: number): string {
  const clipped = truncateToWidth(text, width, "…");
  return clipped + " ".repeat(Math.max(0, width - visibleWidth(clipped)));
}

function renderHeader(width: number, cwd: string, version: string, theme: Theme): string[] {
  if (width <= 0) return [];
  const innerWidth = width - 1;
  const path = cwd.startsWith("/") ? `~/${basename(cwd)}` : cwd;
  if (width >= 12) {
    const [top, bottom] = logoLines(theme);
    const logoRow = (logo: string, text: string): string => {
      const available = Math.max(0, innerWidth - LOGO_CELLS - 1);
      return fitLine(`${logo} ${truncateToWidth(text, available, "…")}`, innerWidth);
    };
    return [
      ` ${logoRow(top, theme.fg("text", `Pi Agent v${version}`))}`,
      ` ${logoRow(bottom, theme.fg("dim", path))}`,
    ];
  }
  const mark = `${foregroundAnsi(CORAL, theme.getColorMode())}P${RESET}${foregroundAnsi(YELLOW, theme.getColorMode())}i${RESET}`;
  const rows = [
    fitLine(`${mark} ${theme.fg("text", `Agent v${version}`)}`, innerWidth),
    fitLine(theme.fg("dim", path), innerWidth),
  ];
  return rows.map((row) => ` ${row}`);
}

export class PolanoxHeader implements Component {
  constructor(
    private readonly getContext: () => ExtensionContext | undefined,
    private readonly version: string,
    private readonly theme: Theme,
  ) {}

  invalidate(): void {}

  render(width: number): string[] {
    const ctx = this.getContext();
    if (!ctx) return [];
    return renderHeader(width, clean(ctx.cwd), clean(this.version), ctx.ui.theme ?? this.theme);
  }
}
