import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { LIMITS } from "./catalog";
import { deleteShopLook } from "./looks/store";
import { onShopDeleted } from "./platformStats";
import { deleteFilesNotIn } from "./seller";
import { subscriptionDoc } from "./subscriptions";

/**
 * Deletes a shop now (CLAUDE.md "Roles & permissions" admin delete, and an
 * assisted shop its owner declined or let expire): the shop, its logo, look,
 * counter and subscription go at once, the rest is purged in small batches
 * by `admin.shops.purgeShop`. An unclaimed shop's placeholder owner goes
 * with it. Returns how many products it had.
 */
export async function deleteShopNow(ctx: MutationCtx, shop: Doc<"shops">): Promise<number> {
  const products = await ctx.db
    .query("products")
    .withIndex("by_shopId", (q) => q.eq("shopId", shop._id))
    .take(LIMITS.maxProducts);
  await deleteFilesNotIn(ctx, shop.logoId ? [shop.logoId] : [], []);
  await deleteShopLook(ctx, shop._id);
  await onShopDeleted(ctx, shop);
  // The subscription goes with the shop; payments are kept as financial
  // history (they carry a snapshot of the shop name).
  const subscription = await subscriptionDoc(ctx, shop._id);
  if (subscription) await ctx.db.delete("subscriptions", subscription._id);
  await ctx.db.delete("shops", shop._id);
  const owner = await ctx.db.get("users", shop.ownerId);
  if (owner?.unclaimed) await ctx.db.delete("users", owner._id);
  await ctx.scheduler.runAfter(0, internal.admin.shops.purgeShop, { shopId: shop._id });
  return products.length;
}
