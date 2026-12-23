import type { RecipientStatus } from "./types";

export type Counts = Record<RecipientStatus, number>;
export const EMPTY_COUNTS: Counts = { queued: 0, sent: 0, failed: 0, skipped: 0, cancelled: 0 };

/** Moves `n` recipients from one status to another (pure). */
export function moveCount(counts: Counts, from: RecipientStatus | null, to: RecipientStatus, n = 1): Counts {
  const next = { ...counts };
  if (from !== null) next[from] = Math.max(0, next[from] - n);
  next[to] += n;
  return next;
}

/** 08:00 UTC today if it's still ahead, else tomorrow's (`startHour` from budget.ts). */
export function nextWindowStart(now: number, startHour: number, afterToday: boolean): number {
  const d = new Date(now);
  const today = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), startHour);
  return afterToday || today <= now ? today + 86_400_000 : today;
}
