import { accessSync, constants, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { CustomEditor, ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { getKeybindings, type TuiMouseEvent, type TuiMouseEventResult } from "@earendil-works/pi-tui";

type ImageAttachment = { type: "image"; data: string; mimeType: string };
type Cursor = { line: number; col: number };
type PatchableEditor = {
  insertTextAtCursor(text: string): void;
  handlePaste(text: string): void;
  handleInput(data: string): void;
  handleMouse(event: TuiMouseEvent): TuiMouseEventResult | undefined;
  getText(): string;
  getCursor(): Cursor;
  setText(text: string): void;
  pastes?: Map<number, string>;
  pasteCounter?: number;
  isInPaste?: boolean;
  jumpMode?: unknown;
};

const IMAGE_EXT = /\.(?:png|jpe?g|webp|gif)$/i;
const EMBEDDED_PATH = /(?<![^\s([{"'`])(?:"((?:file:\/\/|\/|[A-Za-z]:\\)[^"]+\.(?:png|jpe?g|webp|gif))"|'((?:file:\/\/|\/|[A-Za-z]:\\)[^']+\.(?:png|jpe?g|webp|gif))'|`((?:file:\/\/|\/|[A-Za-z]:\\)[^`]+\.(?:png|jpe?g|webp|gif))`|((?:file:\/\/)?(?:\/|[A-Za-z]:\\)(?:\\ |[^\s"'`])+\.(?:png|jpe?g|webp|gif))(?=$|[\s"'`)\]},;]|\.(?=\s|$)))/gi;
type ImageStore = Map<string, string>;

function mimeType(path: string): string {
  const ext = path.slice(path.lastIndexOf(".")).toLowerCase();
  return ext === ".jpg" || ext === ".jpeg" ? "image/jpeg" : ext === ".webp" ? "image/webp" : ext === ".gif" ? "image/gif" : "image/png";
}
function loadImage(path: string): ImageAttachment | undefined {
  try {
    if (!statSync(path).isFile()) return;
    accessSync(path, constants.R_OK);
    return { type: "image", data: readFileSync(path).toString("base64"), mimeType: mimeType(path) };
  } catch { return; }
}
function candidate(raw: string): string | undefined {
  let value = raw.trim().replace(/^(?:"|'|`)(.*)(?:"|'|`)$/s, "$1");
  if (/^file:\/\//i.test(value)) {
    try { value = fileURLToPath(value); } catch { return; }
  }
  value = value.replace(/\\ /g, " ");
  return IMAGE_EXT.test(value) && (/^\//.test(value) || /^[A-Za-z]:[\\/]/.test(value)) ? value : undefined;
}
function nextNumber(text: string): number {
  let max = 0;
  for (const match of text.matchAll(/\[image[ -](\d+)\]/g)) max = Math.max(max, Number(match[1]));
  return max + 1;
}
function rewrite(text: string, store: ImageStore): string {
  let number = nextNumber(text);
  const attach = (raw: string): string | undefined => {
    const path = candidate(raw);
    if (!path || !loadImage(path)) return;
    const token = `[image-${number++}]`;
    store.set(String(number - 1), path);
    return token;
  };
  const whole = attach(text);
  if (whole) return whole;
  EMBEDDED_PATH.lastIndex = 0;
  return text.replace(EMBEDDED_PATH, (full, quotedA?: string, quotedB?: string, quotedC?: string, bare?: string) => attach(quotedA ?? quotedB ?? quotedC ?? bare ?? full) ?? full);
}
function tokenAt(text: string, cursor: Cursor): { start: number; end: number } | undefined {
  const line = text.split("\n")[cursor.line];
  if (line === undefined) return;
  for (const match of line.matchAll(/\[image[ -]\d+\]/g)) {
    const start = match.index!, end = start + match[0].length;
    if (cursor.col > start && cursor.col < end) return { start, end };
  }
}

/** Converts pasted/dropped image paths into compact tokens and attaches their bytes on submit. */
export function installImagePlaceholders(pi: ExtensionAPI) {
  const store: ImageStore = new Map();
  let detachEditor: (() => void) | undefined;
  pi.on("input", (event, ctx) => {
    if (ctx.mode !== "tui") return;
    const images = [...(event.images ?? [])] as ImageAttachment[];
    const seen = new Set<string>();
    for (const match of event.text.matchAll(/\[image[ -](\d+)\]/g)) {
      const path = store.get(match[1]!);
      if (!path || seen.has(path)) continue;
      const image = loadImage(path);
      if (image) { images.push(image); seen.add(path); }
    }
    let number = nextNumber(event.text);
    const attachPath = (raw: string): string => {
      const path = candidate(raw);
      const image = path ? loadImage(path) : undefined;
      if (!path || !image) return raw;
      if (!seen.has(path)) { images.push(image); seen.add(path); }
      const token = `[image-${number++}]`;
      store.set(String(number - 1), path);
      return token;
    };
    const whole = attachPath(event.text);
    EMBEDDED_PATH.lastIndex = 0;
    const text = whole !== event.text ? whole : event.text.replace(EMBEDDED_PATH, (full, a?: string, b?: string, c?: string, d?: string) => attachPath(a ?? b ?? c ?? d ?? full));
    if (text !== event.text || images.length !== (event.images?.length ?? 0)) return { action: "transform" as const, text, images };
    return { action: "continue" as const };
  });

  return {
    attachEditor(editor: CustomEditor) {
      this.detachEditor();
      const instance = editor as unknown as PatchableEditor;
      const insert = instance.insertTextAtCursor;
      const paste = instance.handlePaste;
      const input = instance.handleInput;
      const mouse = instance.handleMouse;
      let disposed = false;
      const moveCursor = (target: Cursor) => {
        const current = editor.getCursor();
        const count = Math.abs(current.col - target.col) + Math.abs(current.line - target.line) + 1;
        for (let i = 0; i < count; i++) {
          const now = editor.getCursor();
          if (now.line === target.line && now.col === target.col) break;
          const right = now.line < target.line || (now.line === target.line && now.col < target.col);
          input.call(editor, right ? "\x1b[C" : "\x1b[D");
        }
      };
      const snap = () => {
        const text = editor.getText(), cursor = editor.getCursor(), t = tokenAt(text, cursor);
        if (!t) return;
        const start = cursor.col - t.start, end = t.end - cursor.col;
        moveCursor({ line: cursor.line, col: start <= end ? t.start : t.end });
      };
      const insertPatched = function(this: CustomEditor, text: string) { insert.call(this, disposed ? text : rewrite(text, store)); };
      const pastePatched = function(this: CustomEditor, text: string) { paste.call(this, disposed ? text : rewrite(text, store)); };
      const inputPatched = function(this: CustomEditor, data: string) {
        if (disposed || instance.isInPaste) return input.call(this, data);
        snap();
        const cursor = editor.getCursor(), text = editor.getText(), line = text.split("\n")[cursor.line] ?? "";
        const token = [...line.matchAll(/\[image[ -]\d+\]/g)].map(m => ({ start: m.index!, end: m.index! + m[0].length })).find(t =>
          getKeybindings().matches(data, "tui.editor.deleteCharBackward") ? cursor.col > t.start && cursor.col <= t.end :
          getKeybindings().matches(data, "tui.editor.deleteCharForward") ? cursor.col >= t.start && cursor.col < t.end : false);
        if (token) {
          const lines = text.split("\n");
          lines[cursor.line] = line.slice(0, token.start) + line.slice(token.end);
          const next = lines.join("\n");
          const pastes = instance.pastes instanceof Map ? new Map(instance.pastes) : undefined;
          const counter = instance.pasteCounter;
          editor.setText(next);
          if (pastes && instance.pastes?.size === 0) { instance.pastes = pastes; instance.pasteCounter = counter; }
          moveCursor({ line: cursor.line, col: token.start });
          return;
        }
        input.call(this, data);
        snap();
      };
      const mousePatched = function(this: CustomEditor, event: TuiMouseEvent): TuiMouseEventResult | undefined { const result = mouse.call(this, event); if (!disposed) snap(); return result; };
      instance.insertTextAtCursor = insertPatched;
      instance.handlePaste = pastePatched;
      instance.handleInput = inputPatched;
      instance.handleMouse = mousePatched;
      detachEditor = () => {
        disposed = true;
        if (instance.insertTextAtCursor === insertPatched) instance.insertTextAtCursor = insert;
        if (instance.handlePaste === pastePatched) instance.handlePaste = paste;
        if (instance.handleInput === inputPatched) instance.handleInput = input;
        if (instance.handleMouse === mousePatched) instance.handleMouse = mouse;
      };
    },
    detachEditor() { detachEditor?.(); detachEditor = undefined; },
    dispose() { this.detachEditor(); store.clear(); },
  };
}
