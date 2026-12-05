import type { Theme } from "@earendil-works/pi-coding-agent";
import type { ContextComposition } from "./context-usage.ts";
import { CONTEXT_CATEGORY_COLORS } from "./context-colors.ts";

/** Paint the occupied range as category-colored cells and leave remaining capacity dim. */
export function renderContextUsageBar(
  width: number,
  percent: number | null | undefined,
  composition: ContextComposition,
  theme: Theme,
  phase?: number,
  compacting = false,
  compactionBlinkOn = false,
): string {
  if (width <= 0) return "";
  const occupied = percent == null ? 0 : Math.round(width * Math.max(0, Math.min(100, percent)) / 100);
  const total = composition.reduce((sum, category) => sum + Math.max(0, category.tokens), 0);
  let cells = "";
  for (let index = 0; index < occupied; index++) {
    const position = total > 0 ? ((index + 0.5) / Math.max(1, occupied)) * total : 0;
    let cumulative = 0;
    let selected = composition.find((category) => {
      cumulative += Math.max(0, category.tokens);
      return position < cumulative;
    });
    if (!selected) selected = composition.find((category) => category.tokens > 0);
    const categoryColor = selected ? CONTEXT_CATEGORY_COLORS[selected.id as keyof typeof CONTEXT_CATEGORY_COLORS] ?? "accent" : "accent";
    cells += compacting && compactionBlinkOn
      ? theme.fg("warning", theme.bold("▰"))
      : theme.fg(categoryColor, "▰");
  }
  const free = Math.max(0, width - occupied);
  const span = Math.min(free, Math.max(1, Math.round(free / 4)));
  const maxStart = free - span;
  const period = Math.max(1, 2 * maxStart);
  const step = phase === undefined ? -1 : phase % period;
  const start = step < 0 ? -1 : step <= maxStart ? step : period - step;
  for (let index = 0; index < free; index++) {
    const active = !compacting && start >= 0 && index >= start && index < start + span;
    cells += compacting && compactionBlinkOn
      ? theme.fg("warning", theme.bold("▱"))
      : active
        ? theme.fg("warning", theme.bold("▱"))
        : theme.fg("dim", "▱");
  }
  return cells;
}

