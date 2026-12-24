import { monthOf, netRecords, summarize, topProducts, type ReportRecord, type ReportSummary, type TopProduct } from "./report";
import { profitOf } from "./pricing";

/**
 * Sales insights (Pro, `salesInsights`; CLAUDE.md "Sales tracking"), pure:
 * totals by day, week (Monday first) and month, best sellers and profit,
 * from the sales' own snapshots and only confirmed, net-of-returns sales.
 */

export type Bar = { key: string; revenue: number; sales: number; items: number };
export type Insights = {
  summary: ReportSummary;
  profit: number;
  /** Counted sales without a cost price, so profit leaves them out. */
  profitUnknown: number;
  byDay: Bar[];
  byWeek: Bar[];
  byMonth: Bar[];
  topByRevenue: TopProduct[];
  topByPieces: TopProduct[];
};

const DAY_MS = 86_400_000;

/** The Monday of a day's week, "YYYY-MM-DD". */
export function weekStart(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const back = (date.getUTCDay() + 6) % 7;
  return new Date(date.getTime() - back * DAY_MS).toISOString().slice(0, 10);
}

function bars(records: readonly ReportRecord[], keyOf: (day: string) => string): Bar[] {
  const rows = new Map<string, Bar>();
  for (const r of records) {
    const key = keyOf(r.day);
    const row = rows.get(key) ?? { key, revenue: 0, sales: 0, items: 0 };
    row.revenue += r.total;
    row.sales += 1;
    row.items += r.quantity;
    rows.set(key, row);
  }
  return [...rows.values()].sort((a, b) => (a.key < b.key ? -1 : 1));
}

export function buildInsights(records: readonly (ReportRecord & { status: "recorded" | "reversed" })[]): Insights {
  const counted = netRecords(records.filter((r) => r.status === "recorded"));
  const { profit, unknown } = profitOf(counted.map((r) => ({ ...r, status: "recorded" as const })));
  return {
    summary: summarize(counted),
    profit,
    profitUnknown: unknown,
    byDay: bars(counted, (d) => d),
    byWeek: bars(counted, weekStart),
    byMonth: bars(counted, monthOf),
    ...topProducts(counted),
  };
}

/** The day `n` days before `day` ("YYYY-MM-DD"). */
export function daysBefore(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) - n * DAY_MS).toISOString().slice(0, 10);
}
