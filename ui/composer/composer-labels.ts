import type { Theme } from "@earendil-works/pi-coding-agent";
import { composerLabelVisibility } from "./layout.ts";

/** Separators inherit their line's metadata tone so they never stand out from nearby text. */
export function metadataSeparator(theme: Theme, tone: "muted" | "dim" = "muted"): string {
  return theme.fg(tone, " · ");
}

export function composerLabels(
  input: {
    project: string;
    branch: string | null;
    model: string;
    thinking?: string;
  },
  theme: Theme,
  width: number,
): { left: string; right: string } {
  const visible = composerLabelVisibility(width);
  const project = theme.fg("accent", input.project);
  const branch = visible.showBranch && input.branch ? theme.fg("muted", ` / ${input.branch}`) : "";
  const projectLabel = ` ${project}${branch} `;
  const parts: string[] = [];
  if (visible.showModel) parts.push(theme.fg("muted", input.model));
  if (visible.showThinking && input.thinking) parts.push(theme.fg("dim", input.thinking));
  const modelLabelText = parts.length ? ` ${parts.join(metadataSeparator(theme))} ` : "";
  return { left: projectLabel, right: modelLabelText };
}

