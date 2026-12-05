/** Timing for the working animation in the context usage bar. */
const INDICATOR_STEP_MS = 60;

let startedAt: number | undefined;

export function setIndicatorActive(on: boolean, now = performance.now()): void {
  startedAt = on ? startedAt ?? now : undefined;
}

export function isIndicatorActive(): boolean {
  return startedAt !== undefined;
}

export function indicatorTick(now = performance.now()): number {
  return startedAt === undefined ? 0 : Math.floor(Math.max(0, now - startedAt) / INDICATOR_STEP_MS);
}
