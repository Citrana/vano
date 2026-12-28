import { addDays, isDay } from "../../../convex/lib/days"
import { ANALYTICS_MAX_DAYS, PERIOD_KINDS, rangeDays, type PeriodKind } from "../../../convex/lib/analytics/period"
import { weekStart } from "../../../convex/lib/salesRecords/insights"
import { daysInMonth, monthOf, previousMonth } from "../../../convex/lib/salesRecords/report"

/**
 * The Analytics period picker's rules (CLAUDE.md "Analytics"), pure. The
 * choice lives in the address: `?period=day|week|month|custom`, `?date=`
 * (a day inside the period) and, for a custom period, `?from=&to=`. Days
 * are the shop's days ("YYYY-MM-DD"); `today` comes from the shop's zone.
 */

export { PERIOD_KINDS, type PeriodKind }

export type PeriodState = {
  kind: PeriodKind
  /** A day inside the period (day / week / month). */
  anchor: string
  /** The days asked from the server: the period, up to today. */
  from: string
  to: string
  /** The period ends after today, so only its first days show. */
  toDate: boolean
}

type Params = { period?: string | null; date?: string | null; from?: string | null; to?: string | null }

const validDay = (v: string | null | undefined): v is string => !!v && isDay(v)

/** The whole natural period around a day (a custom period has no such thing). */
export function naturalRange(kind: Exclude<PeriodKind, "custom">, anchor: string): { from: string; to: string } {
  if (kind === "day") return { from: anchor, to: anchor }
  if (kind === "week") {
    const from = weekStart(anchor)
    return { from, to: addDays(from, 6) }
  }
  const month = monthOf(anchor)
  return { from: `${month}-01`, to: `${month}-${String(daysInMonth(month)).padStart(2, "0")}` }
}

/** The state for a kind and a day; a period that ends after today is cut at today. */
export function periodAt(kind: Exclude<PeriodKind, "custom">, anchor: string, today: string): PeriodState {
  const day = anchor > today ? today : anchor
  const full = naturalRange(kind, day)
  const to = full.to > today ? today : full.to
  return { kind, anchor: day, from: full.from, to, toDate: to !== full.to }
}

/** A custom period: ordered, never in the future, at most a year. */
export function customAt(from: string, to: string, today: string): PeriodState {
  let end = to > today ? today : to
  let start = from > end ? end : from
  if (rangeDays({ from: start, to: end }) > ANALYTICS_MAX_DAYS) start = addDays(end, -(ANALYTICS_MAX_DAYS - 1))
  if (start > end) end = start
  return { kind: "custom", anchor: end, from: start, to: end, toDate: false }
}

/** Reads the address; anything invalid falls back to "this month". */
export function parsePeriod(params: Params, today: string): PeriodState {
  const kind = PERIOD_KINDS.find((k) => k === params.period) ?? "month"
  if (kind === "custom") {
    if (validDay(params.from) && validDay(params.to)) return customAt(params.from, params.to, today)
    return customAt(addDays(today, -29), today, today)
  }
  return periodAt(kind, validDay(params.date) ? params.date : today, today)
}

/** The address for a state; the default (this month) leaves it empty. */
export function periodQuery(state: PeriodState, today: string): Record<string, string> {
  if (state.kind === "custom") return { period: "custom", from: state.from, to: state.to }
  const current = periodAt(state.kind, today, today)
  const isCurrent = current.from === state.from
  if (state.kind === "month" && isCurrent) return {}
  return isCurrent ? { period: state.kind } : { period: state.kind, date: state.anchor }
}

/** The previous (-1) or next (+1) period of a day / week / month; null past today. */
export function stepPeriod(state: PeriodState, direction: -1 | 1, today: string): PeriodState | null {
  if (state.kind === "custom") return null
  const full = naturalRange(state.kind, state.anchor)
  let anchor: string
  if (state.kind === "month") {
    const month = direction < 0 ? previousMonth(monthOf(full.from)) : monthOf(addDays(full.to, 1))
    anchor = `${month}-01`
  } else {
    anchor = direction < 0 ? addDays(full.from, -1) : addDays(full.to, 1)
  }
  if (anchor > today) return null
  return periodAt(state.kind, anchor, today)
}
