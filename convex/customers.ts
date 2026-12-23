import { v } from "convex/values";
import { hasFeature } from "./lib/entitlements";
import { currencyValidator } from "./lib/money";
import { buildCustomers } from "./lib/salesRecords/customers";
import { LIST_MAX } from "./lib/salesRecords/rules";
import { requireOwnShop, sellerQuery } from "./lib/seller";
import { shopTimeZone } from "./lib/timeZone";

/**
 * The customer list (CLAUDE.md "Sales tracking"): Business (`customerList`).
 * Built from the shop's recorded sales (name and phone typed when recording),
 * grouped by phone (else by name): orders, items, total spent after returns,
 * last purchase. Personal data: `ownCustomers.view` only; one currency at a
 * time. Without the plan: `locked`.
 */
export const list = sellerQuery({
  permission: "ownCustomers.view",
  args: { currency: v.optional(currencyValidator) },
  handler: async (ctx, args) => {
    const shop = await requireOwnShop(ctx);
    if (!(await hasFeature(ctx, shop, "customerList"))) return { locked: true as const };
    const loaded = await ctx.db
      .query("salesRecords")
      .withIndex("by_shopId_and_soldAt", (q) => q.eq("shopId", shop._id))
      .order("desc")
      .take(LIST_MAX + 1);
    const currency = args.currency ?? shop.currency;
    const currencies = [shop.currency, ...new Set(loaded.map((r) => r.currency).filter((c) => c !== shop.currency))];
    return {
      locked: false as const,
      currency,
      currencies,
      timeZone: shopTimeZone(shop),
      truncated: loaded.length > LIST_MAX,
      customers: buildCustomers(loaded.slice(0, LIST_MAX).filter((r) => r.currency === currency)),
    };
  },
});
