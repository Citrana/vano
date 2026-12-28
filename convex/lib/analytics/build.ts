import type { Category } from "../catalog";
import { addDays } from "../days";
import { buildInsights, weekStart, type Insights } from "../salesRecords/insights";
import { netOf } from "../salesRecords/pricing";
import {
  group,
  monthOf,
  netRecords,
  productTotals,
  summaryChanges,
  TOP_PRODUCTS,
  type GroupRow,
  type ProductTotals,
  type ReportRecord,
  type ReportSummary,
} from "../salesRecords/report";
import { ANALYTICS_MAX_DAYS, type DayRange } from "./period";
import { SALE_SOURCES, type SaleSource } from "../salesRecords/validators";

/**
 * The Analytics numbers of a period (CLAUDE.md "Analytics"), pure, built from
 * the sales' own snapshots (confirmed sales, after returns). It reuses the
 * insights, report and profit rules: nothing here recounts what they count.
 * The server decides which parts a caller may see.
 */

export type AnalyticsRecord = ReportRecord & { status: "recorded" | "reversed" };

export type OfferRow = { sales: number; revenue: number; discounts: number };
export type OfferResults = {
  /** Sales with no offer. */
  full: OfferRow;
  sale: OfferRow;
  code: OfferRow;
  /** The codes that sold the most, by revenue. */
  codes: { code: string; sales: number; revenue: number }[];
};
export type ReturnsTotals = { sales: number; items: number; amount: number };
export type TeamRow = { userId: string; sales: number; items: number; revenue: number };

export type Analytics = {
  insights: Insights;
  /** Every product that sold, biggest revenue first. */
  products: ProductTotals[];
  /** The slowest sellers (empty while the shop sold no more than `TOP_PRODUCTS` products). */
  leastSold: ProductTotals[];
  bySource: GroupRow<SaleSource>[];
  byCategory: GroupRow<Category>[];
  offers: OfferResults;
  returns: ReturnsTotals;
  team: TeamRow[];
  /** Profit's base: revenue of the sales that carry a cost price. */
  costedRevenue: number;
};

const row = (): OfferRow => ({ sales: 0, revenue: 0, discounts: 0 });

export function buildAnalytics(records: readonly AnalyticsRecord[]): Analytics {
  const insights = buildInsights(records);
  const counted = netRecords(records.filter((r) => r.status === "recorded"));
  const products = productTotals(counted).sort((a, b) => b.revenue - a.revenue || b.items - a.items || a.name.localeCompare(b.name));

  const offers: OfferResults = { full: row(), sale: row(), code: row(), codes: [] };
  const codes = new Map<string, { code: string; sales: number; revenue: number }>();
  const team = new Map<string, TeamRow>();
  let costedRevenue = 0;
  for (const r of counted) {
    const bucket = r.offer?.kind === "code" ? offers.code : r.offer?.kind === "sale" ? offers.sale : offers.full;
    bucket.sales += 1;
    bucket.revenue += r.total;
    bucket.discounts += r.discount;
    if (r.offer?.kind === "code") {
      const c = codes.get(r.offer.code) ?? { code: r.offer.code, sales: 0, revenue: 0 };
      c.sales += 1;
      c.revenue += r.total;
      codes.set(r.offer.code, c);
    }
    if (r.createdBy) {
      const m = team.get(r.createdBy) ?? { userId: r.createdBy, sales: 0, items: 0, revenue: 0 };
      m.sales += 1;
      m.items += r.quantity;
      m.revenue += r.total;
      team.set(r.createdBy, m);
    }
    if (r.unitCost !== undefined) costedRevenue += r.total;
  }
  offers.codes = [...codes.values()].sort((a, b) => b.revenue - a.revenue || a.code.localeCompare(b.code)).slice(0, TOP_PRODUCTS);

  // Returns are read from the confirmed sales before they were netted.
  const returns: ReturnsTotals = { sales: 0, items: 0, amount: 0 };
  for (const r of records) {
    if (r.status !== "recorded" || !r.refundedQuantity) continue;
    returns.sales += 1;
    returns.items += Math.min(r.quantity, r.refundedQuantity);
    returns.amount += r.refundedAmount ?? 0;
  }

  return {
    insights,
    products,
    leastSold:
      products.length > TOP_PRODUCTS
        ? [...products].sort((a, b) => a.items - b.items || a.revenue - b.revenue || a.name.localeCompare(b.name)).slice(0, TOP_PRODUCTS)
        : [],
    bySource: group(counted, (r) => r.source, SALE_SOURCES),
    byCategory: group(counted, (r) => r.category).filter((g) => g.sales > 0),
    offers,
    returns,
    team: [...team.values()].sort((a, b) => b.revenue - a.revenue || b.sales - a.sales),
    costedRevenue,
  };
}

/** Margin in whole percent of the revenue that has a cost price (null without any). */
export function marginPercent(profit: number, costedRevenue: number): number | null {
  return costedRevenue > 0 ? Math.round((profit * 100) / costedRevenue) : null;
}

/** Changes versus the previous period for the key numbers and the profit (null = nothing to compare). */
export function analyticsChanges(current: ReportSummary, previous: ReportSummary | null) {
  return previous === null ? null : summaryChanges(current, previous);
}

export type CustomerMix = { new: number; returning: number; anonymous: number };

/** A customer's key: the phone, else the lower-cased name (the customer list's rule). */
export function customerKey(r: { customerId?: string; customerPhone?: string; customerName?: string }): string | null {
  const name = r.customerName?.trim();
  return r.customerId ?? r.customerPhone ?? (name ? `name:${name.toLowerCase()}` : null);
}

/**
 * New versus returning customers of the period: a customer who bought before
 * `before` (any earlier sale in `earlier`) is returning, anyone else is new;
 * sales with no customer details are counted apart. One count per customer.
 */
export function customerMix(period: readonly AnalyticsRecord[], earlier: readonly AnalyticsRecord[]): CustomerMix {
  const seenBefore = new Set<string>();
  for (const r of earlier) {
    const key = customerKey(r);
    if (key && r.status === "recorded" && netOf(r).quantity > 0) seenBefore.add(key);
  }
  const mix: CustomerMix = { new: 0, returning: 0, anonymous: 0 };
  const counted = new Set<string>();
  for (const r of period) {
    if (r.status !== "recorded" || netOf(r).quantity === 0) continue;
    const key = customerKey(r);
    if (key === null) {
      mix.anonymous += 1;
      continue;
    }
    if (counted.has(key)) continue;
    counted.add(key);
    if (seenBefore.has(key)) mix.returning += 1;
    else mix.new += 1;
  }
  return mix;
}

type Bar = Insights["byDay"][number];

function fill(bars: readonly Bar[], keys: readonly string[]): Bar[] {
  const byKey = new Map(bars.map((b) => [b.key, b]));
  return keys.map((key) => byKey.get(key) ?? { key, revenue: 0, sales: 0, items: 0 });
}

/** One bar per day of the range, empty days included (so a chart shows the gaps). */
export function fillDays(bars: readonly Bar[], range: DayRange): Bar[] {
  const keys: string[] = [];
  for (let d = range.from; d <= range.to && keys.length < ANALYTICS_MAX_DAYS; d = addDays(d, 1)) keys.push(d);
  return fill(bars, keys);
}

/** One bar per week (Monday first) touching the range. */
export function fillWeeks(bars: readonly Bar[], range: DayRange): Bar[] {
  const keys: string[] = [];
  for (let d = weekStart(range.from); d <= range.to && keys.length < ANALYTICS_MAX_DAYS; d = addDays(d, 7)) keys.push(d);
  return fill(bars, keys);
}

/** One bar per calendar month touching the range. */
export function fillMonths(bars: readonly Bar[], range: DayRange): Bar[] {
  const keys: string[] = [];
  for (let m = monthOf(range.from); m <= monthOf(range.to) && keys.length < 14; m = nextMonth(m)) keys.push(m);
  return fill(bars, keys);
}

function nextMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}
