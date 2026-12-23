import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { hasPermission } from "./lib/access";
import { isDay } from "./lib/days";
import { getEntitlements, hasFeature } from "./lib/entitlements";
import { fail } from "./lib/errors";
import { urlOf } from "./lib/images";
import { currencyValidator } from "./lib/money";
import { historyCutoffDay } from "./lib/salesRecords/history";
import { buildInsights } from "./lib/salesRecords/insights";
import { currenciesOf } from "./lib/salesRecords/pricing";
import { REPORT_MAX } from "./lib/salesRecords/report";
import { requireOwnShop, sellerQuery } from "./lib/seller";
import { shopTimeZone } from "./lib/timeZone";

/**
 * Sales insights (CLAUDE.md "Sales tracking"): Pro (`salesInsights`).
 * Totals by day, week and month, best sellers and profit for a range of days
 * of the shop's zone, from the sales' snapshots (confirmed sales, after
 * returns). Profit needs the cost prices, so it's only returned to people who
 * may see them (`ownProducts.manage`). Without the plan: `locked`.
 */
export const summary = sellerQuery({
  permission: "ownSales.manage",
  args: {
    now: v.number(),
    from: v.string(),
    to: v.string(),
    currency: v.optional(currencyValidator),
  },
  handler: async (ctx, args) => {
    const shop = await requireOwnShop(ctx);
    if (!(await hasFeature(ctx, shop, "salesInsights"))) return { locked: true as const };
    if (!isDay(args.from) || !isDay(args.to) || args.from > args.to) fail("SALES_RECORD_INVALID");
    const { limits } = await getEntitlements(ctx, shop, args.now);
    const cutoff = historyCutoffDay(limits.salesHistoryMonths, args.now, shopTimeZone(shop));
    const from = cutoff !== null && args.from < cutoff ? cutoff : args.from;
    const loaded =
      from > args.to
        ? []
        : await ctx.db
            .query("salesRecords")
            .withIndex("by_shopId_and_day", (q) => q.eq("shopId", shop._id).gte("day", from).lte("day", args.to))
            .take(REPORT_MAX + 1);
    const currency = args.currency ?? shop.currency;
    const currencies = currenciesOf(loaded, shop.currency);
    const insights = buildInsights(loaded.filter((r) => r.currency === currency).slice(0, REPORT_MAX));
    const showProfit = hasPermission(ctx.access, "ownProducts.manage");
    const photos = new Map<string, string | null>();
    for (const p of [...insights.topByRevenue, ...insights.topByPieces]) {
      if (p.photoId && !photos.has(p.photoId)) photos.set(p.photoId, await urlOf(ctx, p.photoId as Id<"_storage">));
    }
    const withPhoto = (p: (typeof insights.topByRevenue)[number]) => ({ ...p, photoUrl: p.photoId ? (photos.get(p.photoId) ?? null) : null });
    return {
      locked: false as const,
      from,
      to: args.to,
      currency,
      currencies,
      timeZone: shopTimeZone(shop),
      truncated: loaded.length > REPORT_MAX,
      summary: insights.summary,
      profit: showProfit ? insights.profit : null,
      profitUnknown: showProfit ? insights.profitUnknown : null,
      byDay: insights.byDay,
      byWeek: insights.byWeek,
      byMonth: insights.byMonth,
      topByRevenue: insights.topByRevenue.map(withPhoto),
      topByPieces: insights.topByPieces.map(withPhoto),
    };
  },
});
