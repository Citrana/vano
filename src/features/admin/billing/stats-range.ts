const DAY = 86_400_000

export const STATS_RANGES = ["thisMonth", "today", "last7", "allTime"] as const
export type StatsRange = (typeof STATS_RANGES)[number]

/**
 * The period as the `from` / `to` / `now` the stats query takes (UTC days,
 * like the other admin lists). `to` is left open: nothing is newer than now.
 */
export function statsRange(range: StatsRange, now: number): { now: number; from?: number } {
  const dayStart = now - (now % DAY)
  switch (range) {
    case "today":
      return { now, from: dayStart }
    case "last7":
      return { now, from: dayStart - 6 * DAY }
    case "thisMonth": {
      const d = new Date(now)
      return { now, from: Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) }
    }
    case "allTime":
      return { now }
  }
}
