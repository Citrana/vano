import { currentMonth, previousMonth } from "./report";

/**
 * The sales history window (CLAUDE.md "Sales tracking"): a plan may show
 * only the last N calendar months of recorded sales (`salesHistoryMonths`;
 * null = all). Older sales are kept, never deleted; they just aren't listed,
 * totalled, edited or undone until the plan allows it. Pure: `now` comes
 * from the caller (queries never read the clock).
 */

/** First visible day ("YYYY-MM-DD") for a window of `months` months, or null = no limit. */
export function historyCutoffDay(months: number | null, now: number, timeZone: string): string | null {
  if (months === null) return null;
  let month = currentMonth(now, timeZone);
  for (let i = 1; i < Math.max(1, months); i++) month = previousMonth(month);
  return `${month}-01`;
}

/** Whether a sale made on `day` is inside the window. */
export function withinHistory(day: string, cutoff: string | null): boolean {
  return cutoff === null || day >= cutoff;
}

/** Browsers send `now` rounded to the hour so a query doesn't resubscribe every second. */
export function hourlyNow(now: number): number {
  return now - (now % 3_600_000);
}
