import { v } from "convex/values";
import { hasPermission } from "./lib/access";
import { getEntitlements, hasFeature, shopProducts } from "./lib/entitlements";
import { fail } from "./lib/errors";
import { urlOf } from "./lib/images";
import { moveStock } from "./lib/productStock";
import { historyCutoff } from "./lib/salesRecords/historyWindow";
import { requireOwnProduct, requireOwnShop, sellerMutation, sellerQuery } from "./lib/seller";
import { logShopActivity } from "./lib/shopActivity";
import { shopTimeZone } from "./lib/timeZone";
import {
  addProblem,
  adjustProblem,
  ageDays,
  bandCounts,
  cleanShortText,
  inShopDays,
  isNotSelling,
  leftOf,
  lowAtProblem,
  lowLevel,
  shortTextProblem,
  stockStatus,
  stockTotals,
  tiedUp,
  type StockStatus,
} from "./lib/stockPage";

/**
 * The seller's Stock page (CLAUDE.md "Stock"): what is left and what is
 * selling. The count lives in `products.pieces` and moves only through
 * `lib/productStock.ts`; this file adds the page's reads, "Add stock",
 * "Adjust stock" and the per-product "Running low at" level. Reading needs
 * `ownStock.view`, writing `ownStock.manage`; the stock value also needs
 * `ownProfit.view`. Every plan; the history follows the Sales window.
 */

/** The moves the history lists (sales and the seller's own changes). */
const MOVES = new Set(["sold", "saleEdited", "saleReversed", "saleRefunded", "restocked", "corrected"]);
const HISTORY_MAX = 50;

export const overview = sellerQuery({
  permission: "ownStock.view",
  // `now`: the browser's hour (queries never read the clock); ages follow it.
  args: { now: v.number() },
  handler: async (ctx, { now }) => {
    const shop = await requireOwnShop(ctx);
    const products = await shopProducts(ctx, shop._id);
    const rows = await Promise.all(
      products.map(async (p) => {
        const status = stockStatus(p);
        const age = ageDays(p, p._creationTime, now);
        return {
          _id: p._id,
          name: p.name,
          code: p.code ?? null,
          category: p.category,
          price: p.price,
          coverUrl: await urlOf(ctx, p.imageIds[0]),
          status,
          addedAt: p._creationTime,
          /** Days since the last sale (or since it was added, if it never sold). */
          ageDays: age,
          inShopDays: inShopDays(p._creationTime, now),
          /** In stock (or no count yet) and quiet for 30+ days. */
          notSelling: isNotSelling(status, age),
          /** null = no count yet (an older product). */
          left: p.pieces ?? null,
          leftOf: p.pieces === undefined ? null : leftOf(p.pieces, p.soldPieces),
          sold: p.soldPieces ?? 0,
          lastSoldAt: p.lastSoldAt ?? null,
          lowAt: lowLevel(p),
        };
      }),
    );
    const counts: Record<StockStatus | "all" | "notSelling", number> = {
      all: rows.length,
      available: 0,
      runningLow: 0,
      soldOut: 0,
      noCount: 0,
      notSelling: 0,
    };
    for (const row of rows) counts[row.status] += 1;
    const stuck = rows.filter((r) => r.notSelling);
    counts.notSelling = stuck.length;
    const stuckIds = new Set<string>(stuck.map((r) => r._id));
    const totals = stockTotals(products);
    return {
      currency: shop.currency,
      rows,
      counts,
      units: totals.units,
      // Stock value is profit-level information: owner and Managers only.
      value: hasPermission(ctx.access, "ownProfit.view") ? totals.value : null,
      bands: bandCounts(stuck.map((r) => r.ageDays)),
      // What the stuck items tie up, at selling prices: owner and Managers only.
      tiedUp: hasPermission(ctx.access, "ownProfit.view") ? tiedUp(products.filter((p) => stuckIds.has(p._id))) : null,
      canSell: await hasFeature(ctx, shop, "salesPromotions"),
      canExport: await hasFeature(ctx, shop, "stockExport"),
    };
  },
});

/** A product's stock history (sales, restocks, corrections) inside the plan's history window. */
export const history = sellerQuery({
  permission: "ownStock.view",
  args: { productId: v.id("products"), now: v.number() },
  handler: async (ctx, { productId, now }) => {
    const { shop } = await requireOwnProduct(ctx, productId);
    const cutoff = await historyCutoff(ctx, shop, now);
    // An event is as old as its time (same rule as the product page's history).
    const since = cutoff === null ? 0 : Date.parse(`${cutoff}T00:00:00Z`) - 14 * 3_600_000;
    const events = await ctx.db
      .query("productEvents")
      .withIndex("by_productId_and_at", (q) => q.eq("productId", productId).gte("at", since))
      .order("desc")
      .take(HISTORY_MAX * 3);
    const rows = [];
    for (const e of events) {
      if (!MOVES.has(e.kind) || e.change === undefined || e.balance === undefined) continue;
      const record = e.salesRecordId ? await ctx.db.get("salesRecords", e.salesRecordId) : null;
      rows.push({
        _id: e._id,
        kind: e.kind,
        at: e.at,
        change: e.change,
        balance: e.balance,
        note: e.note ?? null,
        sale: record && record.shopId === shop._id ? { _id: record._id, day: record.day } : null,
      });
      if (rows.length === HISTORY_MAX) break;
    }
    const { limits } = await getEntitlements(ctx, shop, now);
    return { rows, historyMonths: limits.salesHistoryMonths, timeZone: shopTimeZone(shop) };
  },
});

/** Add stock: the quantity is added to what is left (and to "left of"), with an optional note. */
export const add = sellerMutation({
  permission: "ownStock.manage",
  args: { productId: v.id("products"), quantity: v.number(), note: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, { productId, quantity, note }) => {
    const { shop, product } = await requireOwnProduct(ctx, productId);
    if (addProblem(quantity, product.pieces) !== null) fail("STOCK_INVALID");
    const cleanNote = cleanShortText(note);
    if (shortTextProblem(cleanNote) !== null) fail("STOCK_INVALID");
    const now = Date.now();
    await moveStock(ctx, shop, product, (product.pieces ?? 0) + quantity, now, { byUserId: ctx.user._id }, {
      kind: "restocked",
      note: cleanNote ?? undefined,
    });
    await logShopActivity(ctx, shop, {
      actor: ctx.user,
      kind: "stock.added",
      targetId: product._id,
      targetLabel: product.name,
      details: { quantity },
    });
    return null;
  },
});

/** Adjust stock: sets the correct count (never below zero) with a short reason. */
export const adjust = sellerMutation({
  permission: "ownStock.manage",
  args: { productId: v.id("products"), count: v.number(), reason: v.string() },
  returns: v.null(),
  handler: async (ctx, { productId, count, reason }) => {
    const { shop, product } = await requireOwnProduct(ctx, productId);
    if (adjustProblem(count) !== null) fail("STOCK_INVALID");
    const cleanReason = cleanShortText(reason);
    if (cleanReason === null) fail("STOCK_REASON_REQUIRED");
    if (shortTextProblem(cleanReason) !== null) fail("STOCK_INVALID");
    if (count === product.pieces) return null;
    const now = Date.now();
    await moveStock(ctx, shop, product, count, now, { byUserId: ctx.user._id }, { kind: "corrected", note: cleanReason });
    await logShopActivity(ctx, shop, {
      actor: ctx.user,
      kind: "stock.adjusted",
      targetId: product._id,
      targetLabel: product.name,
      details: { fromPieces: product.pieces ?? 0, toPieces: count, reason: cleanReason },
    });
    return null;
  },
});

/** "Running low at": the level where this product is marked Running low on the Stock page only. */
export const setLowAt = sellerMutation({
  permission: "ownStock.manage",
  args: { productId: v.id("products"), lowAt: v.number() },
  returns: v.null(),
  handler: async (ctx, { productId, lowAt }) => {
    const { product } = await requireOwnProduct(ctx, productId);
    if (lowAtProblem(lowAt) !== null) fail("STOCK_INVALID");
    await ctx.db.patch("products", product._id, { lowStockAt: lowAt });
    return null;
  },
});
