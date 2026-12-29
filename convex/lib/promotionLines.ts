import { v } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { stockStatus, STOCK_STATUSES } from "./stockPage";

/**
 * One product line of the Promotions details panel (offers and bundles):
 * what the seller needs to see, never the cost price. `newPrice` is the
 * price computed by the existing rules (a sale's discount, or the best
 * running sale for a bundle's member), `null` when nothing lowers it.
 */
export const promotionLineValidator = v.object({
  _id: v.id("products"),
  name: v.string(),
  coverUrl: v.union(v.string(), v.null()),
  price: v.number(),
  newPrice: v.union(v.number(), v.null()),
  pieces: v.union(v.number(), v.null()),
  status: v.union(...STOCK_STATUSES.map((s) => v.literal(s))),
});

export async function promotionLine(ctx: QueryCtx, product: Doc<"products">, newPrice: number | null) {
  return {
    _id: product._id,
    name: product.name,
    coverUrl: product.imageIds[0] ? await ctx.storage.getUrl(product.imageIds[0]) : null,
    price: product.price,
    newPrice,
    pieces: product.pieces ?? null,
    status: stockStatus(product),
  };
}
