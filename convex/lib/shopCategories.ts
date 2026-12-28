import type { Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { usedCategoriesOf, type Category } from "./catalog";
import { hiddenFromShop, shopProducts } from "./entitlements";

/**
 * The categories a shop actually uses (CLAUDE.md "Categories"): derived from
 * its products, never stored, in the central list's order. Seller editors
 * (Look sections, offers, codes) use `includeHidden: false` so a hidden
 * product doesn't offer a section; admin screens pass `true`.
 */
export async function shopCategoriesInUse(
  ctx: QueryCtx,
  shopId: Id<"shops">,
  options: { includeHidden?: boolean } = {},
): Promise<Category[]> {
  const products = await shopProducts(ctx, shopId);
  return usedCategoriesOf(options.includeHidden ? products : products.filter((p) => !hiddenFromShop(p)));
}

/** True when the shop has at least one product in the category. */
export async function shopUsesCategory(ctx: QueryCtx, shopId: Id<"shops">, category: Category): Promise<boolean> {
  const product = await ctx.db
    .query("products")
    .withIndex("by_shopId_and_category", (q) => q.eq("shopId", shopId).eq("category", category))
    .first();
  return product !== null;
}
