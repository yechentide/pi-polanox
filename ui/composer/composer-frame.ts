import { stripVTControlCharacters } from "node:util";
import { truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";

export const COMPOSER_SHELF_LINES = 4;

export function padComposerFrame(
  lines: string[],
  width: number,
  paint: (text: string) => string,
  min = COMPOSER_SHELF_LINES,
): string[] {
  if (lines.length >= min || lines.length < 2) return lines;
  const out = lines.slice();
  let bottom = out.length - 1;
  for (let i = out.length - 1; i >= 1; i--) {
    if (stripVTControlCharacters(out[i] ?? "").match(/[╰└]/u)) {
      bottom = i;
      break;
    }
  }
  while (out.length < min) {
    out.splice(bottom, 0, frameRow("", width, paint));
    bottom += 1;
  }
  return out;
}

export function frameRow(body: string, width: number, paint: (text: string) => string): string {
  if (width <= 0) return "";
  if (width === 1) return paint("│");
  const inner = Math.max(0, width - 2);
  const text = visibleWidth(body) > inner ? truncateToWidth(body, inner, "") : body;
  const gap = Math.max(0, inner - visibleWidth(text));
  return `${paint("│")}${text}${" ".repeat(gap)}${paint("│")}`;
}

export function inscribedBorder(
  left: string,
  right: string,
  width: number,
  paint: (text: string) => string,
  open: string,
  close: string,
): string {
  if (width <= 0) return "";
  if (width === 1) return paint(open);
  if (width === 2) return paint(open + close);

  let leftText = left;
  let rightText = right;
  const corners = 2;
  const minFill = 1;
  while (
    corners + visibleWidth(leftText) + visibleWidth(rightText) + minFill > width &&
    visibleWidth(rightText) > 0
  ) {
    rightText = truncateToWidth(rightText, Math.max(0, visibleWidth(rightText) - 1), "");
  }
  while (
    corners + visibleWidth(leftText) + visibleWidth(rightText) + minFill > width &&
    visibleWidth(leftText) > 0
  ) {
    leftText = truncateToWidth(leftText, Math.max(0, visibleWidth(leftText) - 1), "");
  }
  const fill = Math.max(minFill, width - corners - visibleWidth(leftText) - visibleWidth(rightText));
  return `${paint(open)}${leftText}${paint("─".repeat(fill))}${rightText}${paint(close)}`;
}

export function frameComposerLines(
  lines: string[],
  opts: {
    width: number;
    paint: (text: string) => string;
  },
): string[] {
  if (lines.length < 2) return lines;
  let bottom = -1;
  for (let i = lines.length - 1; i >= 1; i--) {
    if (stripVTControlCharacters(lines[i] ?? "").match(/[╰└]/u)) {
      bottom = i;
      break;
    }
  }
  if (bottom < 1) bottom = lines.length - 1;

  const out = lines.slice();
  for (let i = 1; i < bottom; i++) {
    out[i] = sideBorder(out[i] ?? "", opts.width, opts.paint);
  }
  return out;
}

function sideBorder(line: string, width: number, paint: (text: string) => string): string {
  let body = line.startsWith(" ") ? line.slice(2) : line;
  if (body.endsWith(" ")) body = body.slice(0, -1);
  const inner = Math.max(0, width - 3);
  if (visibleWidth(body) > inner) body = truncateToWidth(body, inner, "");
  const gap = Math.max(0, inner - visibleWidth(body));
  return `${paint("│")} ${body}${" ".repeat(gap)}${paint("│")}`;
}

