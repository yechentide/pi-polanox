import type { BundledTheme } from "shiki";
import { polanoxShikiTheme, polanoxTheme, type PolanoxThemeJson } from "./themes.ts";
import { mixHex } from "./theme-palette.ts";

export type DiffColors = {
  fg: string;
  contextBg: string;
  addBg: string;
  removeBg: string;
  addWordBg: string;
  removeWordBg: string;
  lineNumberFg: string;
  borderFg: string;
  headerFg: string;
};

export type DiffConfig = {
  theme: BundledTheme;
  splitMinWidth: number;
  colors: DiffColors;
};

/** Diff colors derive from the active theme's roles, keeping palette and style switches consistent. */
export function diffColors(theme: PolanoxThemeJson): DiffColors {
  const role = (name: string): string | undefined => {
    const ref = theme.colors[name];
    return ref ? theme.vars[ref] : undefined;
  };
  const bg = theme.vars.mantle ?? theme.vars.panelSoft ?? theme.vars.panel ?? theme.vars.bg ?? "#000000";
  const green = role("success") ?? "#9ece6a";
  const red = role("error") ?? "#f7768e";
  return {
    fg: role("text") ?? "#c0caf5",
    contextBg: bg,
    addBg: mixHex(green, bg, 0.1),
    removeBg: mixHex(red, bg, 0.12),
    addWordBg: mixHex(green, bg, 0.25),
    removeWordBg: mixHex(red, bg, 0.3),
    lineNumberFg: role("dim") ?? "#737aa2",
    borderFg: role("border") ?? "#3b4261",
    headerFg: role("accent") ?? "#7aa2f7",
  };
}

export function diffAppearance(themeName?: string): Pick<DiffConfig, "theme" | "colors"> {
  const theme = polanoxTheme(themeName) ?? polanoxTheme("tokyo-night")!;
  return { theme: polanoxShikiTheme(themeName) as BundledTheme, colors: diffColors(theme) };
}

export function createDefaultDiffConfig(): DiffConfig {
  return { splitMinWidth: 100, ...diffAppearance() };
}

export function ansiColor(hex: string, background = false): string {
  const rgb = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
  return `\x1b[${background ? 48 : 38};2;${rgb.join(";")}m`;
}

/** Never allow source text or paths to issue terminal control sequences. */
export function sanitizeDiffText(text: string): string {
  return text.replace(/\t/g, "    ").replace(/[\x00-\x1f\x7f-\x9f]/g,
    (char) => `\\x${char.charCodeAt(0).toString(16).padStart(2, "0")}`);
}

export const DIFF_MAX_BYTES = 256 * 1024;
export const DIFF_MAX_ROWS = 2000;
