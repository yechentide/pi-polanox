import { CURSOR_MARKER } from "@earendil-works/pi-tui";

const REVERSE_ON = "\x1b[7m";
const REVERSE_OFF = "\x1b[27m";
// Pi wraps the editor caret in APC fake-cursor markers before terminal composition.
const FAKE_CURSOR_START = "\x1b_pi:fc\x07";

const CARET_CELL = /(?:\x1b_pi:c\x07)?\x1b_pi:fc\x07([\s\S]*?)\x1b_pi:\/fc\x07/;
const IMAGE_TOKEN_TAIL = /^image[ -]\d+\]/;

type CaretCell = { start: number; end: number; cell: string; marker: string };

function caretCell(line: string): CaretCell | undefined {
  const match = CARET_CELL.exec(line);
  if (!match) return undefined;
  const cell = match[1]!;
  const marker = match[0].startsWith(CURSOR_MARKER) ? CURSOR_MARKER : "";
  return { start: match.index, end: match.index + match[0].length, cell, marker };
}

/**
 * Highlight a whole `[image-N]` token when the caret is on the object
 * (fake cursor sits on `[`). Caret after `]` is a normal caret.
 *
 * Pure string transform over one rendered editor line (ANSI intact); lines
 * without a caret or without an adjacent image token pass through unchanged.
 */
export function paintImageTokenAtCaret(line: string): string {
  const caret = caretCell(line);
  if (!caret) return line;
  // Only the start boundary is "on" the object. Caret after `]` is a normal caret.
  if (caret.cell !== "[") return line;
  const tail = IMAGE_TOKEN_TAIL.exec(line.slice(caret.end));
  if (!tail) return line;
  return `${line.slice(0, caret.start)}${caret.marker}${REVERSE_ON}[${tail[0]}${REVERSE_OFF}${line.slice(caret.end + tail[0].length)}`;
}

/** Paint the caret's image token on the one rendered line that holds the caret. */
export function paintImageTokenAtCaretLines(lines: string[]): string[] {
  const index = lines.findIndex((line) => line.includes(FAKE_CURSOR_START));
  if (index === -1) return lines;
  const painted = paintImageTokenAtCaret(lines[index]!);
  if (painted === lines[index]) return lines;
  const out = lines.slice();
  out[index] = painted;
  return out;
}

