import { datePresets } from "../../components/data-table/date-presets"

export const PERIODS = ["last7", "last30", "thisMonth", "all"] as const
export type Period = (typeof PERIODS)[number]

/** Earliest day sent for "all time"; the server clamps it to the plan's history window. */
export const ALL_TIME_FROM = "2000-01-01"

/** The `from` / `to` days (the list's URL filters) of a period; "" = open ended. Pure. */
export function periodRange(period: Period, now: number, timeZone: string): { from: string; to: string } {
  if (period === "all") return { from: "", to: "" }
  const { presets } = datePresets(now, timeZone)
  const found = presets.find((p) => p.key === period)
  return found ? { from: found.from, to: found.to } : { from: "", to: "" }
}

/** Which period chip matches the current filters, or null for a custom range. */
export function activePeriod(filters: { from?: string; to?: string }, now: number, timeZone: string): Period | null {
  const from = filters.from ?? ""
  const to = filters.to ?? ""
  return PERIODS.find((p) => {
    const r = periodRange(p, now, timeZone)
    return r.from === from && r.to === to
  }) ?? null
}

/** Days sent to the insights query for the current filters. */
export function insightsRange(filters: { from?: string; to?: string }, today: string): { from: string; to: string } {
  const to = filters.to || today
  const from = filters.from || ALL_TIME_FROM
  return from > to ? { from: to, to } : { from, to }
}
