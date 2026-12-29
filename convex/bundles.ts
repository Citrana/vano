import { v, type Infer } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { categoryValidator } from "./lib/catalog";
import { shopCategoriesInUse } from "./lib/shopCategories";
import { hasFeature, hiddenFromShop, requireCan, shopProducts } from "./lib/entitlements";
import { fail } from "./lib/errors";
import { currencyValidator } from "./lib/money";
import { promotionLine, promotionLineValidator } from "./lib/promotionLines";
import {
  bundleNameProblem,
  bundlePriceProblem,
  bundleQuantityProblem,
  bundleScheduleProblem,
  bundleWarning,
  BUNDLES_MAX,
  eligibleProducts,
} from "./lib/bundles/rules";
import { shopBundles, writeBundleLiveAndSchedule } from "./lib/bundles/store";
import { bundleGroupValidator, bundleInputFields, bundleSourceValidator, type BundleGroup } from "./lib/bundles/validators";
import { bestSaleFor } from "./lib/sales/active";
import { liveSalesFor, pickerProducts } from "./lib/sales/store";
import {
  requireOwnShop,
  sellerMutation,
  sellerQuery,
  type SellerMutationCtx,
  type SellerQueryCtx,
} from "./lib/seller";
import { logShopActivity } from "./lib/shopActivity";
import type { ActivityKind } from "./lib/team";
import { ageDays, isNotSelling, stockStatus } from "./lib/stockPage";

/**
 * The seller's bundles (CLAUDE.md "Bundles"): "any N items from a group
 * for one price", shown under Promotions → Offers. Creating, editing,
 * duplicating and resuming need the `salesPromotions` plan feature; pausing
 * and deleting work on any plan. Permission is the Offers one.
 */

const PERMISSION = "ownOffers.manage" as const;

const bundleFields = {
  _id: v.id("bundles"),
  name: v.string(),
  quantity: v.number(),
  price: v.number(),
  group: bundleGroupValidator,
  source: bundleSourceValidator,
  startsAt: v.number(),
  endsAt: v.union(v.number(), v.null()),
  paused: v.boolean(),
  adminPause: v.union(v.object({ at: v.number(), reason: v.string() }), v.null()),
  live: v.boolean(),
  version: v.number(),
};
const bundleValidator = v.object(bundleFields);
export type SellerBundle = Infer<typeof bundleValidator>;

function toBundle(b: Doc<"bundles">): SellerBundle {
  return {
    _id: b._id,
    name: b.name,
    quantity: b.quantity,
    price: b.price,
    group: b.group,
    source: b.source,
    startsAt: b.startsAt,
    endsAt: b.endsAt ?? null,
    paused: b.paused,
    adminPause: b.adminPause ?? null,
    live: b.live,
    version: b.version,
  };
}

async function requireOwnBundle(ctx: SellerQueryCtx, bundleId: Id<"bundles">) {
  const shop = await requireOwnShop(ctx);
  const bundle = await ctx.db.get("bundles", bundleId);
  if (!bundle || bundle.shopId !== shop._id) fail("NOT_FOUND");
  return { shop, bundle };
}

/** The bundles list, with how many products can be taken in each. */
export const listMine = sellerQuery({
  permission: PERMISSION,
  args: {},
  returns: v.object({
    entitled: v.boolean(),
    currency: currencyValidator,
    bundles: v.array(v.object({ ...bundleFields, products: v.number(), warning: v.union(v.literal("notLower"), v.null()) })),
  }),
  handler: async (ctx) => {
    const shop = await requireOwnShop(ctx);
    const products = (await shopProducts(ctx, shop._id)).filter((p) => !hiddenFromShop(p));
    const sales = await liveSalesFor(ctx, shop);
    const rows = (await shopBundles(ctx, shop._id)).map((b) => {
      const members = eligibleProducts(b.group, products);
      const prices = members.map((p) => bestSaleFor(p, sales, shop.currency)?.price ?? p.price);
      return { ...toBundle(b), products: members.length, warning: bundleWarning(prices, b.quantity, b.price) };
    });
    return { entitled: await hasFeature(ctx, shop, "salesPromotions"), currency: shop.currency, bundles: rows };
  },
});

/** The products a bundle can take, for the details panel (price = the best running sale, else normal). */
export const details = sellerQuery({
  permission: PERMISSION,
  args: { bundleId: v.id("bundles") },
  returns: v.object({ products: v.array(promotionLineValidator) }),
  handler: async (ctx, args) => {
    const { shop, bundle } = await requireOwnBundle(ctx, args.bundleId);
    const products = (await shopProducts(ctx, shop._id)).filter((p) => !hiddenFromShop(p));
    const sales = await liveSalesFor(ctx, shop);
    const lines = [];
    for (const product of eligibleProducts(bundle.group, products)) {
      lines.push(await promotionLine(ctx, product, bestSaleFor(product, sales, shop.currency)?.price ?? null));
    }
    return { products: lines };
  },
});

/**
 * What the editor needs: the shop's products (picker, preview, warning),
 * which of them are "Not selling" (for the browser `now`), categories in
 * use and the bundle being edited.
 */
export const editor = sellerQuery({
  permission: PERMISSION,
  args: { bundleId: v.optional(v.string()), now: v.number() },
  returns: v.object({
    entitled: v.boolean(),
    currency: currencyValidator,
    categories: v.array(categoryValidator),
    count: v.number(),
    products: v.array(
      v.object({
        _id: v.id("products"),
        name: v.string(),
        price: v.number(),
        salePrice: v.number(),
        category: categoryValidator,
        soldOut: v.boolean(),
        coverUrl: v.union(v.string(), v.null()),
        notSelling: v.boolean(),
      }),
    ),
    bundle: v.union(bundleValidator, v.null()),
  }),
  handler: async (ctx, args) => {
    const shop = await requireOwnShop(ctx);
    const all = await shopBundles(ctx, shop._id);
    const id = args.bundleId === undefined ? null : ctx.db.normalizeId("bundles", args.bundleId);
    const bundle = id ? (all.find((b) => b._id === id) ?? null) : null;
    const raw = await shopProducts(ctx, shop._id);
    const sales = await liveSalesFor(ctx, shop);
    const stuck = new Set(
      raw.filter((p) => isNotSelling(stockStatus(p), ageDays(p, p._creationTime, args.now))).map((p) => p._id as string),
    );
    const products = (await pickerProducts(ctx, shop._id)).map((p) => ({
      ...p,
      salePrice: bestSaleFor(p, sales, shop.currency)?.price ?? p.price,
      notSelling: stuck.has(p._id),
    }));
    return {
      entitled: await hasFeature(ctx, shop, "salesPromotions"),
      currency: shop.currency,
      categories: await shopCategoriesInUse(ctx, shop._id),
      count: all.length,
      products,
      bundle: bundle ? toBundle(bundle) : null,
    };
  },
});

type BundleInput = Infer<ReturnType<typeof v.object<typeof bundleInputFields>>>;

/** Checks and cleans what the seller sent (the editor runs the same pure rules first). */
function cleanBundleInput(
  products: readonly Doc<"products">[],
  input: BundleInput,
  now: number,
  keepStart?: number,
) {
  if (bundleNameProblem(input.name) !== null) fail("BUNDLE_INVALID");
  if (bundleQuantityProblem(input.quantity) !== null) fail("BUNDLE_INVALID");
  if (bundlePriceProblem(input.price, input.quantity) !== null) fail("BUNDLE_INVALID");
  if (input.source === "category" ? input.group.kind !== "category" : input.group.kind !== "products") fail("BUNDLE_INVALID");
  if (bundleScheduleProblem({ startsAt: input.startsAt, endsAt: input.endsAt }, now) !== null) fail("BUNDLE_SCHEDULE_INVALID");
  if (input.endsAt !== undefined && input.endsAt <= now) fail("BUNDLE_SCHEDULE_INVALID");

  const own = new Set<Id<"products">>(products.map((p) => p._id));
  const ownIds = (ids: readonly Id<"products">[]) => {
    const unique = [...new Set(ids)];
    if (unique.some((id) => !own.has(id))) fail("NOT_FOUND");
    return unique;
  };
  const g = input.group;
  const group: BundleGroup =
    g.kind === "products"
      ? { kind: "products", productIds: ownIds(g.productIds) }
      : { kind: "category", category: g.category, excludedIds: ownIds(g.excludedIds) };

  const shown = products.filter((p) => !hiddenFromShop(p));
  if (eligibleProducts(group, shown).length < input.quantity) fail("BUNDLE_NO_PRODUCTS");
  return {
    name: input.name.trim(),
    quantity: input.quantity,
    price: input.price,
    group,
    source: input.source,
    startsAt: input.startsAt ?? keepStart ?? now,
    endsAt: input.endsAt,
  };
}

async function logBundle(ctx: SellerMutationCtx, shopId: Id<"shops">, kind: ActivityKind, id: Id<"bundles">, name: string) {
  await logShopActivity(ctx, { _id: shopId }, { actor: ctx.user, kind, targetId: id, targetLabel: name });
}

export const create = sellerMutation({
  permission: PERMISSION,
  args: bundleInputFields,
  returns: v.id("bundles"),
  handler: async (ctx, input) => {
    const shop = await requireOwnShop(ctx);
    await requireCan(ctx, shop, { kind: "feature", feature: "salesPromotions" });
    if ((await shopBundles(ctx, shop._id)).length >= BUNDLES_MAX) fail("TOO_MANY_BUNDLES");
    const now = Date.now();
    const fields = cleanBundleInput(await shopProducts(ctx, shop._id), input, now);
    const id = await ctx.db.insert("bundles", { shopId: shop._id, ...fields, paused: false, live: false, version: 1, updatedAt: now });
    await writeBundleLiveAndSchedule(ctx, (await ctx.db.get("bundles", id))!, now);
    await logBundle(ctx, shop._id, "bundle.created", id, fields.name);
    return id;
  },
});

/** Edits a bundle; `expectedVersion` refuses a stale edit (`BUNDLE_STALE`). */
export const update = sellerMutation({
  permission: PERMISSION,
  args: { bundleId: v.id("bundles"), expectedVersion: v.number(), ...bundleInputFields },
  returns: v.null(),
  handler: async (ctx, { bundleId, expectedVersion, ...input }) => {
    const { shop, bundle } = await requireOwnBundle(ctx, bundleId);
    await requireCan(ctx, shop, { kind: "feature", feature: "salesPromotions" });
    if (bundle.version !== expectedVersion) fail("BUNDLE_STALE");
    const now = Date.now();
    const keepStart = bundle.startsAt <= now ? bundle.startsAt : undefined;
    const fields = cleanBundleInput(await shopProducts(ctx, shop._id), input, now, keepStart);
    await ctx.db.patch("bundles", bundleId, { ...fields, version: bundle.version + 1, updatedAt: now });
    await writeBundleLiveAndSchedule(ctx, (await ctx.db.get("bundles", bundleId))!, now);
    await logBundle(ctx, shop._id, "bundle.updated", bundleId, fields.name);
    return null;
  },
});

/** Copies a bundle, paused, so the seller reviews it first. */
export const duplicate = sellerMutation({
  permission: PERMISSION,
  args: { bundleId: v.id("bundles"), name: v.string() },
  returns: v.id("bundles"),
  handler: async (ctx, { bundleId, name }) => {
    const { shop, bundle } = await requireOwnBundle(ctx, bundleId);
    await requireCan(ctx, shop, { kind: "feature", feature: "salesPromotions" });
    if ((await shopBundles(ctx, shop._id)).length >= BUNDLES_MAX) fail("TOO_MANY_BUNDLES");
    if (bundleNameProblem(name) !== null) fail("BUNDLE_INVALID");
    const now = Date.now();
    const ended = bundle.endsAt !== undefined && bundle.endsAt <= now;
    const id = await ctx.db.insert("bundles", {
      shopId: shop._id,
      name: name.trim(),
      quantity: bundle.quantity,
      price: bundle.price,
      group: bundle.group,
      source: bundle.source,
      startsAt: ended ? now : bundle.startsAt,
      endsAt: ended ? undefined : bundle.endsAt,
      paused: true,
      live: false,
      version: 1,
      updatedAt: now,
    });
    await writeBundleLiveAndSchedule(ctx, (await ctx.db.get("bundles", id))!, now);
    await logBundle(ctx, shop._id, "bundle.created", id, name.trim());
    return id;
  },
});

export const pause = sellerMutation({
  permission: PERMISSION,
  args: { bundleId: v.id("bundles") },
  returns: v.null(),
  handler: async (ctx, { bundleId }) => {
    const { bundle } = await requireOwnBundle(ctx, bundleId);
    if (bundle.paused) return null;
    const now = Date.now();
    await ctx.db.patch("bundles", bundleId, { paused: true, version: bundle.version + 1, updatedAt: now });
    await writeBundleLiveAndSchedule(ctx, (await ctx.db.get("bundles", bundleId))!, now);
    await logBundle(ctx, bundle.shopId, "bundle.paused", bundleId, bundle.name);
    return null;
  },
});

export const resume = sellerMutation({
  permission: PERMISSION,
  args: { bundleId: v.id("bundles") },
  returns: v.null(),
  handler: async (ctx, { bundleId }) => {
    const { shop, bundle } = await requireOwnBundle(ctx, bundleId);
    if (!bundle.paused && bundle.adminPause === undefined) return null;
    await requireCan(ctx, shop, { kind: "feature", feature: "salesPromotions" });
    const now = Date.now();
    await ctx.db.patch("bundles", bundleId, { paused: false, adminPause: undefined, version: bundle.version + 1, updatedAt: now });
    await writeBundleLiveAndSchedule(ctx, (await ctx.db.get("bundles", bundleId))!, now);
    await logBundle(ctx, shop._id, "bundle.resumed", bundleId, bundle.name);
    return null;
  },
});

export const remove = sellerMutation({
  permission: PERMISSION,
  args: { bundleId: v.id("bundles") },
  returns: v.null(),
  handler: async (ctx, { bundleId }) => {
    const { bundle } = await requireOwnBundle(ctx, bundleId);
    await ctx.db.delete("bundles", bundleId);
    await logBundle(ctx, bundle.shopId, "bundle.deleted", bundleId, bundle.name);
    return null;
  },
});

