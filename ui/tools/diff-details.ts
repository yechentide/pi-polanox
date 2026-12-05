export type WriteDiffPreview = { patch?: string; note?: string };
export type WriteDiffDetails = { polanoxDiff: WriteDiffPreview };

/** New writes use polanoxDiff; saved pi-slate results remain readable. */
export function readWriteDiffPreview(details: unknown): WriteDiffPreview | undefined {
  if (!details || typeof details !== "object") return undefined;
  const data = details as { polanoxDiff?: unknown; slateDiff?: unknown };
  const preview = data.polanoxDiff ?? data.slateDiff;
  if (!preview || typeof preview !== "object") return undefined;
  const { patch, note } = preview as { patch?: unknown; note?: unknown };
  return {
    ...(typeof patch === "string" ? { patch } : {}),
    ...(typeof note === "string" ? { note } : {}),
  };
}
