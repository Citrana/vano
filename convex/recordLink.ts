import { v } from "convex/values";
import { accountQuery } from "./lib/access";
import { currentShopAccess, shopAccessFor } from "./lib/shopAccess";

/**
 * The seller-only "Record a sale" link in the WhatsApp order message
 * (CLAUDE.md "Sales tracking"): `/dashboard/sales/record?shop=<slug>&product=<id>…`.
 * The link carries no secret: this query decides what it may open for the
 * signed-in caller. Anything that isn't theirs (unknown shop, a shop they
 * can't use, a role without `ownSales.manage`) is the same `notAllowed`, so
 * it never says whether a shop exists. `record` re-checks everything.
 */
export const resolve = accountQuery({
  args: { shop: v.string(), product: v.string() },
  handler: async (ctx, args) => {
    const slug = args.shop.trim().toLowerCase();
    const shop = await ctx.db
      .query("shops")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
    const access = shop ? await shopAccessFor(ctx, ctx.access, shop) : null;
    if (!shop || !access || !access.permissions.has("ownSales.manage")) return { status: "notAllowed" as const };
    const productId = ctx.db.normalizeId("products", args.product);
    const product = productId ? await ctx.db.get("products", productId) : null;
    if (!product || product.shopId !== shop._id) return { status: "productNotFound" as const, shopId: shop._id, shopName: shop.name };
    const current = await currentShopAccess(ctx, ctx.access);
    return {
      status: "ok" as const,
      shopId: shop._id,
      shopName: shop.name,
      productId: product._id,
      /** False: the page switches the caller's current shop first (`team.switchShop`). */
      isCurrent: current?.shop._id === shop._id,
    };
  },
});
