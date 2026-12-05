import type { SessionEntry } from "@earendil-works/pi-coding-agent";

/** Sum known usage costs for the active session branch; null means incomplete data. */
export function sessionCost(entries: readonly SessionEntry[]): number | null {
  let total = 0;
  let incomplete = false;
  const seen = new Set<string>();

  for (const entry of entries) {
    if (seen.has(entry.id)) continue;
    seen.add(entry.id);

    let usage: unknown;
    let expected = false;
    if (entry.type === "message" && (entry.message.role === "assistant" || entry.message.role === "toolResult")) {
      usage = "usage" in entry.message ? entry.message.usage : undefined;
      expected = entry.message.role === "assistant";
    } else if (entry.type === "compaction" || entry.type === "branch_summary" || entry.type === "usage") {
      usage = entry.usage;
      expected = true;
    } else {
      continue;
    }

    const details = typeof usage === "object" && usage !== null ? usage as { cost?: { total?: unknown } } : undefined;
    const cost = details?.cost?.total;
    if (typeof cost !== "number" || !Number.isFinite(cost) || cost < 0) {
      if (expected) incomplete = true;
      continue;
    }
    total += cost;
    if (!Number.isFinite(total)) incomplete = true;
  }

  return incomplete ? null : total;
}
