import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import {
  CONVERT_MAX_DOCS,
  PREVIEW_SAMPLE,
  convertDiscount,
  convertMinor,
  hasMoney,
  isSwitchable,
  rateProblem,
} from "./lib/currencyChange";
import { fail } from "./lib/errors";
import { currencyValidator, type Currency } from "./lib/money";
import { requireNotSupport, requireOwnShop, sellerMutation, sellerQuery } from "./lib/seller";
import { logShopActivity } from "./lib/shopActivity";

/**
 * Switching the shop's currency (CLAUDE.md "Money"). Owner and Managers
 * only (`ownShop.manage`), never in support mode. Prices change only when
 * the seller sends an exchange rate; recorded sales are never touched.
 */

type MoneyDocs = {
  products: Doc<"products">[];
  sales: Doc<"sales">[];
  codes: Doc<"discountCodes">[];
};

/** The documents a conversion rewrites, or null when there are too many. */
async function moneyDocs(ctx: QueryCtx, shopId: Id<"shops">): Promise<MoneyDocs | null> {
  const products = await ctx.db
    .query("products")
    .withIndex("by_shopId", (q) => q.eq("shopId", shopId))
    .take(CONVERT_MAX_DOCS + 1);
  const sales = await ctx.db
    .query("sales")
    .withIndex("by_shopId", (q) => q.eq("shopId", shopId))
    .take(CONVERT_MAX_DOCS + 1);
  const codes = await ctx.db
    .query("discountCodes")
    .withIndex("by_shopId", (q) => q.eq("shopId", shopId))
    .take(CONVERT_MAX_DOCS + 1);
  if (products.length + sales.length + codes.length > CONVERT_MAX_DOCS) return null;
  return { products, sales, codes };
}

function checkTarget(shop: Doc<"shops">, currency: Currency, rate?: number): void {
  if (!isSwitchable(currency)) fail("CURRENCY_NOT_AVAILABLE");
  if (currency === shop.currency) fail("CURRENCY_SAME");
  if (rate !== undefined && rateProblem(rate) !== null) fail("CURRENCY_RATE_INVALID");
}

/** What converting at `rate` would do: counts and a few products, old → new. */
export const preview = sellerQuery({
  permission: "ownShop.manage",
  args: { currency: currencyValidator, rate: v.number() },
  handler: async (ctx, args) => {
    const shop = await requireOwnShop(ctx);
    checkTarget(shop, args.currency, args.rate);
    const docs = await moneyDocs(ctx, shop._id);
    if (!docs) fail("CURRENCY_TOO_LARGE");
    const sample = docs.products.slice(0, PREVIEW_SAMPLE).map((p) => ({
      name: p.name,
      from: p.price,
      to: convertMinor(p.price, args.rate, args.currency),
    }));
    const tooHigh = docs.products.some((p) => convertMinor(p.price, args.rate, args.currency) === null);
    return {
      from: shop.currency,
      products: docs.products.length,
      sales: docs.sales.filter((s) => hasMoney(s.discount)).length,
      codes: docs.codes.filter((c) => hasMoney(c.discount)).length,
      sample,
      tooHigh,
    };
  },
});

export const change = sellerMutation({
  permission: "ownShop.manage",
  args: {
    currency: currencyValidator,
    /** The currency the seller saw; a mismatch means someone changed it meanwhile. */
    expectedCurrency: currencyValidator,
    /** Missing = keep every number as it is (no conversion). */
    rate: v.optional(v.number()),
  },
  returns: v.object({ converted: v.boolean() }),
  handler: async (ctx, args) => {
    requireNotSupport(ctx);
    const shop = await requireOwnShop(ctx);
    if (shop.currency !== args.expectedCurrency) fail("CURRENCY_STALE");
    checkTarget(shop, args.currency, args.rate);

    const { rate } = args;
    if (rate !== undefined) {
      const docs = await moneyDocs(ctx, shop._id);
      if (!docs) fail("CURRENCY_TOO_LARGE");
      const now = Date.now();
      // Work everything out first: one bad value refuses the whole switch.
      const products = docs.products.map((p) => {
        const price = convertMinor(p.price, rate, args.currency);
        const costPrice = p.costPrice === undefined ? undefined : convertMinor(p.costPrice, rate, args.currency);
        if (price === null || costPrice === null) fail("CURRENCY_RATE_INVALID");
        return { id: p._id, price, costPrice };
      });
      const sales = docs.sales.map((s) => {
        const discount = convertDiscount(s.discount, rate, args.currency);
        if (!discount) fail("CURRENCY_RATE_INVALID");
        return { doc: s, discount };
      });
      const codes = docs.codes.map((c) => {
        const discount = convertDiscount(c.discount, rate, args.currency);
        if (!discount) fail("CURRENCY_RATE_INVALID");
        return { doc: c, discount };
      });
      for (const p of products) {
        await ctx.db.patch("products", p.id, {
          price: p.price,
          ...(p.costPrice === undefined ? {} : { costPrice: p.costPrice }),
          updatedAt: now,
        });
      }
      // A version bump makes an editor open on the old numbers say "changed meanwhile".
      for (const { doc, discount } of sales) {
        if (hasMoney(doc.discount)) {
          await ctx.db.patch("sales", doc._id, { discount, version: doc.version + 1, updatedAt: now });
        }
      }
      for (const { doc, discount } of codes) {
        if (hasMoney(doc.discount)) {
          await ctx.db.patch("discountCodes", doc._id, { discount, version: doc.version + 1, updatedAt: now });
        }
      }
    }

    await ctx.db.patch("shops", shop._id, { currency: args.currency });
    await logShopActivity(ctx, shop, {
      actor: ctx.user,
      kind: "shop.currencyChanged",
      targetLabel: shop.name,
      details: { fromCurrency: shop.currency, toCurrency: args.currency, rate },
    });
    return { converted: rate !== undefined };
  },
});
