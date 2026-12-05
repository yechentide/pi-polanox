import { allCatppuccinThemes, THEME_SCHEMA, type CatppuccinThemeJson } from "./catppuccin.ts";
import { effortPalette } from "./theme-palette.ts";

/**
 * Theme palettes used by Polanox's diff rendering, originally ported from pi-slate.
 * All hex values live in `vars`; `colors` references those palette entries.
 */

export type PolanoxThemeJson = CatppuccinThemeJson;

type ThemeSpec = { name: string; vars: Record<string, string>; colors: Record<string, string> & { border: string; borderAccent: string }; export: { pageBg: string; cardBg: string; infoBg: string } };

function buildTheme(spec: ThemeSpec): PolanoxThemeJson {
  const effort = effortPalette(spec.vars[spec.colors.border]!, spec.vars[spec.colors.borderAccent]!);
  return {
    $schema: THEME_SCHEMA, name: spec.name,
    vars: { ...spec.vars, ...effort.vars },
    colors: { ...spec.colors, ...effort.colors },
    export: spec.export,
  };
}

const TOKYO_NIGHT = buildTheme({
  name: "tokyo-night",
  vars: {
    bg: "#1a1b26",
    panel: "#1f2335",
    surface: "#24283b",
    text: "#c0caf5",
    muted: "#9aa5ce",
    dim: "#737aa2",
    border: "#3b4261",
    accent: "#7aa2f7",
    green: "#9ece6a",
    red: "#f7768e",
    yellow: "#e0af68",
    orange: "#ff9e64",
    purple: "#bb9af7",
    cyan: "#7dcfff",
  },
  colors: {
    accent: "accent",
    border: "border",
    borderAccent: "accent",
    borderMuted: "border",
    success: "green",
    error: "red",
    warning: "yellow",
    muted: "muted",
    dim: "dim",
    text: "text",
    thinkingText: "muted",
    selectedBg: "surface",
    scrollbarTrack: "bg",
    scrollbarThumb: "border",
    searchMatchBg: "surface",
    searchMatchText: "text",
    userMessageBg: "bg",
    userMessageText: "text",
    customMessageBg: "panel",
    customMessageText: "text",
    customMessageLabel: "accent",
    toolPendingBg: "bg",
    toolSuccessBg: "bg",
    toolErrorBg: "panel",
    toolTitle: "text",
    toolOutput: "muted",
    mdHeading: "text",
    mdLink: "accent",
    mdLinkUrl: "dim",
    mdCode: "accent",
    mdCodeBlock: "text",
    mdCodeBlockBorder: "border",
    mdQuote: "muted",
    mdQuoteBorder: "border",
    mdHr: "border",
    mdListBullet: "accent",
    toolDiffAdded: "green",
    toolDiffRemoved: "red",
    toolDiffContext: "muted",
    syntaxComment: "dim",
    syntaxKeyword: "purple",
    syntaxFunction: "accent",
    syntaxVariable: "text",
    syntaxString: "green",
    syntaxNumber: "orange",
    syntaxType: "yellow",
    syntaxOperator: "cyan",
    syntaxPunctuation: "muted",
    bashMode: "green",
  },
  export: { pageBg: "#1a1b26", cardBg: "#1a1b26", infoBg: "#1f2335" },
});

const BLACK_METAL = buildTheme({
  name: "black-metal",
  vars: {
    text: "#c1c1c1",
    muted: "#999999",
    dim: "#888888",
    border: "#404040",
    borderAccent: "#aaaaaa",
    accent: "#dd9999",
    panel: "#141414",
    panelSoft: "#0d0d0d",
    green: "#486e6f",
    red: "#a06666",
    yellow: "#dd9999",
    orange: "#a06666",
    purple: "#999999",
    errorBg: "#1a0d0d",
    comment: "#666666",
    string: "#a0b4b5",
  },
  colors: {
    accent: "accent",
    border: "border",
    borderAccent: "borderAccent",
    borderMuted: "border",
    success: "green",
    error: "red",
    warning: "yellow",
    muted: "muted",
    dim: "dim",
    text: "text",
    thinkingText: "muted",
    selectedBg: "panel",
    scrollbarTrack: "border",
    scrollbarThumb: "muted",
    searchMatchBg: "panel",
    searchMatchText: "text",
    userMessageBg: "panel",
    userMessageText: "text",
    customMessageBg: "panelSoft",
    customMessageText: "text",
    customMessageLabel: "accent",
    toolPendingBg: "panelSoft",
    toolSuccessBg: "panelSoft",
    toolErrorBg: "errorBg",
    toolTitle: "text",
    toolOutput: "muted",
    mdHeading: "accent",
    mdLink: "accent",
    mdLinkUrl: "dim",
    mdCode: "accent",
    mdCodeBlock: "text",
    mdCodeBlockBorder: "border",
    mdQuote: "muted",
    mdQuoteBorder: "border",
    mdHr: "border",
    mdListBullet: "accent",
    toolDiffAdded: "green",
    toolDiffRemoved: "red",
    toolDiffContext: "muted",
    syntaxComment: "comment",
    syntaxKeyword: "accent",
    syntaxFunction: "text",
    syntaxVariable: "text",
    syntaxString: "string",
    syntaxNumber: "orange",
    syntaxType: "borderAccent",
    syntaxOperator: "muted",
    syntaxPunctuation: "dim",
    bashMode: "green",
  },
  export: { pageBg: "#000000", cardBg: "#0d0d0d", infoBg: "#141414" },
});

// Build once: palette mixing must not repeat on runtime theme lookups.
const POLANOX_THEMES = [TOKYO_NIGHT, BLACK_METAL, ...allCatppuccinThemes()];

/** Fallback copies use a namespaced internal name; Pi de-duplicates themes by name, not filename. */
export const POLANOX_THEME_PREFIX = "polanox-";
const LEGACY_SLATE_THEME_PREFIX = "slate-";

/** Bundled theme name for a shipped theme or its user-directory fallback copy. */
export function polanoxThemeBase(name: string | undefined): string | undefined {
  if (!name) return undefined;
  // Existing user themes retain their names; support both namespaces without rewriting files.
  const prefix = [POLANOX_THEME_PREFIX, LEGACY_SLATE_THEME_PREFIX].find((prefix) => name.startsWith(prefix));
  const base = prefix ? name.slice(prefix.length) : name;
  return POLANOX_THEMES.some((theme) => theme.name === base) ? base : undefined;
}

/** A built-in Polanox palette by name (or namespaced copy name), or undefined for external themes. */
export function polanoxTheme(name: string | undefined): PolanoxThemeJson | undefined {
  const base = polanoxThemeBase(name);
  return base ? POLANOX_THEMES.find((theme) => theme.name === base) : undefined;
}

/** Syntax-highlighting theme for a built-in palette, or the Polanox default for external themes. */
export function polanoxShikiTheme(name: string | undefined): string {
  const theme = polanoxTheme(name);
  const catppuccin = /^catppuccin-([a-z]+)-[a-z]+$/.exec(theme?.name ?? "");
  if (catppuccin) return `catppuccin-${catppuccin[1]}`;
  if (theme?.name === "black-metal") return "github-dark";
  return "tokyo-night";
}
