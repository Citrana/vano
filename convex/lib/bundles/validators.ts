import { v, type Infer } from "convex/values";
import { categoryValidator } from "../catalog";

/**
 * The shape of a bundle (CLAUDE.md "Bundles"): "any N items from a group
 * for one price". Shared by the schema, the seller / public functions and
 * the UI. The group has the same shape as the first two kinds of a sale
 * target, so `saleAppliesTo` decides membership (no second rule).
 */
export const bundleGroupValidator = v.union(
  v.object({ kind: v.literal("products"), productIds: v.array(v.id("products")) }),
  v.object({
    kind: v.literal("category"),
    category: categoryValidator,
    excludedIds: v.array(v.id("products")),
  }),
);
export type BundleGroup = Infer<typeof bundleGroupValidator>;

/** How the seller built the group (the Not selling snapshot is stored as products). */
export const bundleSourceValidator = v.union(v.literal("products"), v.literal("category"), v.literal("notSelling"));
export type BundleSource = Infer<typeof bundleSourceValidator>;

/** What the seller sends to create or edit a bundle. */
export const bundleInputFields = {
  name: v.string(),
  /** Items the customer takes (N). */
  quantity: v.number(),
  /** Price of the whole bundle, minor units. */
  price: v.number(),
  group: bundleGroupValidator,
  source: bundleSourceValidator,
  /** Missing = start now. UTC ms. */
  startsAt: v.optional(v.number()),
  /** Missing = until paused or deleted. UTC ms. */
  endsAt: v.optional(v.number()),
};

/** A basket line the customer picked (the price is never sent). */
export const basketItemValidator = v.object({
  productId: v.string(),
  size: v.optional(v.string()),
  color: v.optional(v.string()),
});
