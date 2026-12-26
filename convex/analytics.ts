import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { hasPermission } from "./lib/access";
import {
  analyticsChanges,
  buildAnalytics,
  customerMix,
  fillDays,
  fillMonths,
  fillWeeks,
  marginPercent,
  type AnalyticsRecord,
} from "./lib/analytics/build";
import { clampToHistory, comparisonFor, periodKindValidator, periodProblem, previousRange, type DayRange } from "./lib/analytics/period";
import { shopCodes } from "./lib/discountCodes/store";
import { getEntitlements, hasFeature, shopProducts } from "./lib/entitlements";
import { fail } from "./lib/errors";
import { withCustomerDetails } from "./lib/customerStore";
import { urlOf } from "./lib/images";
import { currencyValidator } from "./lib/money";
import { historyCutoffDay } from "./lib/salesRecords/history";
import { currenciesOf } from "./lib/salesRecords/pricing";
import { change, REPORT_MAX, type Change, type GroupRow, type ReportSummary } from "./lib/salesRecords/report";
import type { Bar } from "./lib/salesRecords/insights";
import type { Category } from "./lib/catalog";
import type { OfferResults, CustomerMix, ReturnsTotals } from "./lib/analytics/build";
import type { SaleSource } from "./lib/salesRecords/validators";
import type { ShopTotals } from "./lib/statsTotals";
import { LIST_MAX } from "./lib/salesRecords/rules";
import { requireOwnShop, sellerQuery } from "./lib/seller";
import { shopStatsTotals } from "./lib/statsTotals";
import { memberLabel } from "./lib/team";
import { shopTimeZone } from "./lib/timeZone";

/**
 * The Analytics page (CLAUDE.md "Analytics"): the one place for a period's
 * sales numbers, trends, best sellers, profit, views and taps, stock,
 * returns, customers, team and offer results. One query; every part is
 * decided on its own, by the caller's permission and the shop's plan:
 *
 * - `null` = this role never sees it (no permission); the page leaves it out.
 * - `{ locked: true }` = the plan lacks it; the page shows the lock card.
 *
 * Sales come from the confirmed sales' snapshots, after returns, on the
 * shop's days (`salesRecords.day`); views and taps use the same day strings
 * as UTC days. Free sees the plan's history window only; the comparison with
 * the previous period is `null` when that period starts before it. Profit,
 * cost prices and stock value need `ownProfit.view` and are never sent
 * without it. Queries never read the clock: the browser sends `now`.
 */


type Locked = { locked: true };
/** A part of the page: `null` = never for this role, `Locked` = the plan lacks it. */
type Part<T> = null | Locked | ({ locked: false } & T);
type PhotoRow = { productId: string; name: string; items: number; revenue: number; photoUrl: string | null };

type SalesPart = {
  summary: ReportSummary;
  previous: ReportSummary | null;
  changes: { revenue: Change; items: Change; count: Change; average: Change; discounts: Change } | null;
  bySource: GroupRow<SaleSource>[];
  byCategory: GroupRow<Category>[];
};
type TrendsPart = { byDay: Bar[]; byWeek: Bar[]; byMonth: Bar[] };
type ProductsPart = {
  rows: { productId: string; name: string; items: number; revenue: number; cost: number | null; margin: number | null }[];
  topByRevenue: PhotoRow[];
  topByPieces: PhotoRow[];
  leastSold: PhotoRow[];
};
type ProfitPart = { profit: number; profitUnknown: number; margin: number | null; change: Change | null };
type TrafficPart = {
  current: ShopTotals;
  previous: ShopTotals;
  codes: { codeId: Id<"discountCodes">; code: string; uses: number; maxUses: number | null }[];
};
type StockPart = {
  unsold: { productId: string; name: string; code: string | null; pieces: number; photoUrl: string | null }[];
  unsoldCount: number;
  /** Cost of the stock: only with the profit permission and the insights plan. */
  value: { amount: number; unknown: number; currency: Doc<"shops">["currency"] } | null;
};
type TeamPart = { label: string; sales: number; items: number; revenue: number }[];

const LOCKED: Locked = { locked: true };
/** Rows of the products table (the shop's products are capped far below). */
const TABLE_MAX = 500;
/** Unsold products shown (the rest is counted). */
const UNSOLD_SHOWN = 5;

async function recordsIn(ctx: QueryCtx, shopId: Id<"shops">, range: DayRange): Promise<Doc<"salesRecords">[]> {
  return await ctx.db
    .query("salesRecords")
    .withIndex("by_shopId_and_day", (q) => q.eq("shopId", shopId).gte("day", range.from).lte("day", range.to))
    .take(REPORT_MAX + 1);
}

export const summary = sellerQuery({
  // The page opens for anyone with a part of it; each part checks its own permission below.
  permission: ["ownSales.manage", "ownReports.view", "ownStats.view"],
  args: {
    now: v.number(),
    from: v.string(),
    to: v.string(),
    /** One currency at a time, never summed; missing = the shop's current one. */
    currency: v.optional(currencyValidator),
    /** What the person picked: decides the period compared with (missing = the days right before). */
    period: v.optional(periodKindValidator),
  },
  handler: async (ctx, args) => {
    const shop = await requireOwnShop(ctx);
    const requested: DayRange = { from: args.from, to: args.to };
    if (periodProblem(requested) !== null) fail("ANALYTICS_PERIOD_INVALID");

    const can = (permission: Parameters<typeof hasPermission>[1]) => hasPermission(ctx.access, permission);
    const seesSales = can("ownSales.manage") || can("ownReports.view");
    const seesProfit = can("ownProfit.view");
    const timeZone = shopTimeZone(shop);
    const { limits } = await getEntitlements(ctx, shop, args.now);
    const cutoff = historyCutoffDay(limits.salesHistoryMonths, args.now, timeZone);
    const feature = (key: Parameters<typeof hasFeature>[2]) => hasFeature(ctx, shop, key);
    const currency = args.currency ?? shop.currency;

    // --- Sales (everything but views, taps and stock) -----------------------
    const { range, hiddenOlder } = clampToHistory(requested, cutoff);
    const kind = args.period ?? "custom";
    const previous = comparisonFor(requested, cutoff, kind);

    let currencies = [shop.currency];
    let truncated = false;
    let sales: SalesPart | null = null;
    let trends: Part<TrendsPart> = null;
    let products: Part<ProductsPart> = null;
    let profit: Part<ProfitPart> = null;
    let returns: Part<ReturnsTotals> = null;
    let customers: Part<CustomerMix & { earlierTruncated: boolean }> = null;
    let team: Part<{ rows: TeamPart }> = null;
    let offers: Part<OfferResults> = null;
    const soldProductIds = new Set<string>();

    if (seesSales) {
      const loaded = range ? await recordsIn(ctx, shop._id, range) : [];
      const before = previous ? await recordsIn(ctx, shop._id, previous) : [];
      currencies = currenciesOf([...loaded, ...before], shop.currency);
      truncated = loaded.length > REPORT_MAX;
      const current = loaded.filter((r) => r.currency === currency).slice(0, REPORT_MAX);
      const prior = before.filter((r) => r.currency === currency).slice(0, REPORT_MAX);
      const a = buildAnalytics(current);
      const prev = previous ? buildAnalytics(prior) : null;
      for (const p of a.products) soldProductIds.add(p.productId);
      const changes = analyticsChanges(a.insights.summary, prev ? prev.insights.summary : null);

      sales = {
        summary: a.insights.summary,
        previous: prev ? prev.insights.summary : null,
        changes,
        bySource: a.bySource,
        byCategory: a.byCategory,
      };

      if (await feature("salesInsights")) {
        const shown = range ?? requested;
        trends = {
          locked: false,
          byDay: fillDays(a.insights.byDay, shown),
          byWeek: fillWeeks(a.insights.byWeek, shown),
          byMonth: fillMonths(a.insights.byMonth, shown),
        };
        const photoUrls = new Map<string, string | null>();
        const lists = [a.insights.topByRevenue, a.insights.topByPieces, a.leastSold];
        for (const p of lists.flat()) {
          if (p.photoId && !photoUrls.has(p.photoId)) photoUrls.set(p.photoId, await urlOf(ctx, p.photoId as Id<"_storage">));
        }
        const withPhoto = <P extends { photoId: string | null }>(p: P) => ({ ...p, photoUrl: p.photoId ? (photoUrls.get(p.photoId) ?? null) : null });
        // Cost and margin only for people who may see cost prices.
        const row = (p: (typeof a.products)[number]) => ({
          productId: p.productId,
          name: p.name,
          items: p.items,
          revenue: p.revenue,
          cost: seesProfit ? p.cost : null,
          margin: seesProfit && p.costedRevenue > 0 ? p.costedRevenue - p.cost : null,
        });
        products = {
          locked: false,
          rows: a.products.slice(0, TABLE_MAX).map(row),
          topByRevenue: a.insights.topByRevenue.map(withPhoto),
          topByPieces: a.insights.topByPieces.map(withPhoto),
          leastSold: a.leastSold.map((p) => withPhoto({ productId: p.productId, name: p.name, photoId: p.photoId, items: p.items, revenue: p.revenue })),
        };
      } else {
        trends = LOCKED;
        products = LOCKED;
      }

      if (!seesProfit) profit = null;
      else if (!(await feature("salesInsights"))) profit = LOCKED;
      else {
        const margin = marginPercent(a.insights.profit, a.costedRevenue);
        profit = {
          locked: false,
          profit: a.insights.profit,
          profitUnknown: a.insights.profitUnknown,
          margin,
          change: prev ? change(a.insights.profit, prev.insights.profit) : null,
        };
      }

      returns = (await feature("salesRefunds")) ? { locked: false, ...a.returns } : LOCKED;

      if (await feature("salesAttribution")) {
        const labels = new Map<string, string>();
        for (const m of a.team) labels.set(m.userId, memberLabel(await ctx.db.get("users", m.userId as Id<"users">)));
        team = {
          locked: false,
          rows: a.team.map((m) => ({ label: labels.get(m.userId) ?? "—", sales: m.sales, items: m.items, revenue: m.revenue })),
        };
      } else team = LOCKED;

      offers = (await feature("offerResults")) ? { locked: false, ...a.offers } : LOCKED;

      if (!can("ownCustomers.view")) customers = null;
      else if (!(await feature("customerList"))) customers = LOCKED;
      else {
        const earlier = range
          ? await ctx.db
              .query("salesRecords")
              .withIndex("by_shopId_and_day", (q) => q.eq("shopId", shop._id).lt("day", range.from))
              .order("desc")
              .take(LIST_MAX)
          : [];
        customers = {
          locked: false,
          ...customerMix(
            (await withCustomerDetails(ctx, current as Doc<"salesRecords">[])) as AnalyticsRecord[],
            (await withCustomerDetails(ctx, earlier.filter((r) => r.currency === currency))) as AnalyticsRecord[],
          ),
          earlierTruncated: earlier.length === LIST_MAX,
        };
      }
    }

    // --- Views and taps (UTC days, not limited by the sales history) --------
    let traffic: Part<TrafficPart> = null;
    if (can("ownStats.view")) {
      if (!(await feature("shopStats"))) traffic = LOCKED;
      else {
        const prevDays = previousRange(requested, kind);
        traffic = {
          locked: false,
          current: await shopStatsTotals(ctx, shop._id, requested.from, requested.to),
          previous: await shopStatsTotals(ctx, shop._id, prevDays.from, prevDays.to),
          codes: (await shopCodes(ctx, shop._id))
            .map((c) => ({ codeId: c._id, code: c.code, uses: c.uses, maxUses: c.maxUses ?? null }))
            .sort((a, b) => b.uses - a.uses || a.code.localeCompare(b.code))
            .slice(0, 5),
        };
      }
    }

    // --- Stock (current, not a period) ---------------------------------------
    let stock: StockPart | null = null;
    // Which products sold is sales data: it needs the sales permissions too.
    if (seesSales && can("ownProducts.view")) {
      const all = await shopProducts(ctx, shop._id);
      const inStock = all.filter((p) => (p.pieces ?? 0) > 0);
      const unsold = inStock
        .filter((p) => !soldProductIds.has(p._id))
        .sort((a, b) => (b.pieces ?? 0) - (a.pieces ?? 0) || a.name.localeCompare(b.name));
      const shown = [];
      for (const p of unsold.slice(0, UNSOLD_SHOWN)) {
        shown.push({
          productId: p._id,
          name: p.name,
          code: p.code ?? null,
          pieces: p.pieces ?? 0,
          photoUrl: await urlOf(ctx, p.imageIds[0]),
        });
      }
      // Stock value is cost: only with the profit permission, and only for the Pro insights plan.
      const value =
        seesProfit && (await feature("salesInsights"))
          ? {
              amount: inStock.reduce((sum, p) => sum + (p.costPrice === undefined ? 0 : p.costPrice * (p.pieces ?? 0)), 0),
              unknown: inStock.filter((p) => p.costPrice === undefined).length,
              currency: shop.currency,
            }
          : null;
      stock = { unsold: shown, unsoldCount: unsold.length, value };
    }

    return {
      requested,
      /** What the plan leaves of the period (null = the whole period is older than the history). */
      range,
      previous,
      hiddenOlder,
      cutoff,
      historyMonths: limits.salesHistoryMonths,
      timeZone,
      currency,
      currencies,
      truncated,
      sales,
      trends,
      products,
      profit,
      traffic,
      stock,
      returns,
      customers,
      team,
      offers,
    };
  },
});
