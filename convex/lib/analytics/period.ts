import { v } from "convex/values";
import { addDays, isDay } from "../days";
import { daysInMonth, monthOf } from "../salesRecords/report";

/**
 * Analytics periods (CLAUDE.md "Analytics"), pure. A period is two days,
 * "YYYY-MM-DD", both included: sales days are in the shop's time zone, views
 * and taps use the same strings as UTC days. The page sends the days; the
 * server checks and compares them with the period before.
 */

export const PERIOD_KINDS = ["day", "week", "month", "custom"] as const;
export type PeriodKind = (typeof PERIOD_KINDS)[number];
export const periodKindValidator = v.union(v.literal("day"), v.literal("week"), v.literal("month"), v.literal("custom"));

/** Longest period one query reads (the previous one is read too). */
export const ANALYTICS_MAX_DAYS = 366;

export type DayRange = { from: string; to: string };

const DAY_MS = 86_400_000;

/** How many days a range covers, both ends included. */
export function rangeDays(range: DayRange): number {
  return Math.round((Date.parse(`${range.to}T00:00:00Z`) - Date.parse(`${range.from}T00:00:00Z`)) / DAY_MS) + 1;
}

export function periodProblem(range: DayRange): "invalid" | "order" | "tooLong" | null {
  if (!isDay(range.from) || !isDay(range.to)) return "invalid";
  if (range.from > range.to) return "order";
  return rangeDays(range) > ANALYTICS_MAX_DAYS ? "tooLong" : null;
}

/**
 * The period compared with, by kind: a month → the month before up to the
 * same day (the whole month before when this one is whole); a week → the
 * week before, the same number of days; a day → the day before; custom (or a
 * month that doesn't start on the 1st) → the same number of days right
 * before it. A current period "to date" is compared with the same stretch of
 * the previous one, never with a whole one.
 */
export function previousRange(range: DayRange, kind: PeriodKind = "custom"): DayRange {
  const days = rangeDays(range);
  if (kind === "month" && range.from.endsWith("-01") && monthOf(range.to) === monthOf(range.from)) {
    const month = monthOf(addDays(range.from, -1));
    const last = daysInMonth(month);
    const wholeMonth = Number(range.to.slice(8, 10)) === daysInMonth(monthOf(range.from));
    const day = wholeMonth ? last : Math.min(Number(range.to.slice(8, 10)), last);
    return { from: `${month}-01`, to: `${month}-${String(day).padStart(2, "0")}` };
  }
  if ((kind === "week" && days <= 7) || (kind === "day" && days === 1)) {
    const from = addDays(range.from, kind === "week" ? -7 : -1);
    return { from, to: addDays(from, days - 1) };
  }
  return { from: addDays(range.from, -days), to: addDays(range.from, -1) };
}

/**
 * What the plan's history window leaves of a range (`cutoff` null = no limit):
 * the days actually read, and whether older days were left out. A range
 * entirely before the cutoff is `null` (nothing visible).
 */
export function clampToHistory(range: DayRange, cutoff: string | null): { range: DayRange | null; hiddenOlder: boolean } {
  if (cutoff === null || range.from >= cutoff) return { range, hiddenOlder: false };
  if (range.to < cutoff) return { range: null, hiddenOlder: true };
  return { range: { from: cutoff, to: range.to }, hiddenOlder: true };
}

/** The period to compare with, or null when it begins before the history window (shown as "—"). */
export function comparisonFor(range: DayRange, cutoff: string | null, kind: PeriodKind = "custom"): DayRange | null {
  const previous = previousRange(range, kind);
  return cutoff !== null && previous.from < cutoff ? null : previous;
}
