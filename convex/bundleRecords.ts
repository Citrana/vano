import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { normalizeLegacyColors } from "./lib/colors";
import { fail } from "./lib/errors";
import { urlOf } from "./lib/images";
import { buildBasket, type BasketResult, type Candidate } from "./lib/bundles/basket";
import { allocateBundle } from "./lib/bundles/pricing";
import { eligibleProducts } from "./lib/bundles/rules";
import { applyPieces, notifyFewLeft, notifySoldOut, piecesTracked, recordProductEvent } from "./lib/productStock";
import { bestSaleFor } from "./lib/sales/active";
import { liveSalesFor } from "./lib/sales/store";
import { hasFeature, hiddenFromShop, shopProducts } from "./lib/entitlements";
import { discountPercent } from "./lib/salesRecords/pricing";
import { noteProblem, soldAtProblem } from "./lib/salesRecords/rules";
import { saleSourceValidator } from "./lib/salesRecords/validators";
import { requireOwnShop, sellerMutation, sellerQuery, type SellerQueryCtx } from "./lib/seller";
import { logShopActivity } from "./lib/shopActivity";
import { takePieces } from "./lib/stock";
import { localDay, timeZoneProblem } from "./lib/timeZone";
import { resolveSaleCustomer, zoneFor } from "./salesRecords";

/**
 * Recording a bundle sale (CLAUDE.md "Bundles"): the same bundle the
 * customer got is applied on the server and every item becomes one recorded
 * sale (a `salesRecords` row sharing a `bundleId`), so stock, reports,
 * returns, profit and customers work as for any sale. Needs
 * `ownSales.manage`, every plan; the price is always recomputed here.
 */

const PERMISSION = "ownSales.manage" as const;

const itemValidator = v.object({
  productId: v.id("products"),
  size: v.optional(v.string()),
  color: v.optional(v.string()),
});

/** The shop's products the bundle's group covers, priced as a customer pays now. */
async function candidatesFor(ctx: SellerQueryCtx, shop: Doc<"shops">, bundle: Doc<"bundles">) {
  const products = (await shopProducts(ctx, shop._id)).filter((p) => !hiddenFromShop(p));
  const sales = await liveSalesFor(ctx, shop);
  const members = eligibleProducts(bundle.group, products.map((p) => ({ ...p, soldOut: false })));
  const real = new Map(products.map((p) => [p._id, p]));
  const candidates: Candidate[] = [];
  for (const m of members) {
    const p = real.get(m._id)!;
    const tracked = p.pieces !== undefined && (await hasFeature(ctx, shop, "stockManagement"));
    candidates.push({
      _id: p._id,
      name: p.name,
      unit: bestSaleFor(p, sales, shop.currency)?.price ?? p.price,
      sizes: p.sizes,
      colors: normalizeLegacyColors(p.colors),
      pieces: tracked ? (p.pieces ?? 0) : null,
    });
  }
  return { products: real, candidates };
}

async function requireOwnBundle(ctx: SellerQueryCtx, bundleId: Id<"bundles">) {
  const shop = await requireOwnShop(ctx);
  const bundle = await ctx.db.get("bundles", bundleId);
  if (!bundle || bundle.shopId !== shop._id) fail("NOT_FOUND");
  return { shop, bundle };
}

function priced(result: BasketResult) {
  if (!result.ok) fail(result.problem === "stock" ? "SALES_RECORD_STOCK" : "BUNDLE_BASKET_INVALID");
  return result;
}

/** What the sale dialog shows for a bundle: the products to pick from. */
export const options = sellerQuery({
  permission: PERMISSION,
  args: { bundleId: v.id("bundles") },
  handler: async (ctx, { bundleId }) => {
    const { shop, bundle } = await requireOwnBundle(ctx, bundleId);
    const { products, candidates } = await candidatesFor(ctx, shop, bundle);
    return {
      bundle: { _id: bundle._id, name: bundle.name, quantity: bundle.quantity, price: bundle.price },
      currency: shop.currency,
      products: await Promise.all(
        candidates.map(async (c) => ({
          _id: c._id as Id<"products">,
          name: c.name,
          unit: c.unit,
          sizes: [...c.sizes],
          colors: [...c.colors],
          left: c.pieces,
          coverUrl: await urlOf(ctx, products.get(c._id as Id<"products">)?.imageIds[0]),
        })),
      ),
    };
  },
});

/** The server's price for a basket (what `record` will charge); a problem is returned. */
export const quote = sellerQuery({
  permission: PERMISSION,
  args: { bundleId: v.id("bundles"), items: v.array(itemValidator) },
  handler: async (ctx, { bundleId, items }) => {
    const { shop, bundle } = await requireOwnBundle(ctx, bundleId);
    const { candidates } = await candidatesFor(ctx, shop, bundle);
    return buildBasket(candidates, items, bundle);
  },
});

/** Records the bundle sale: one sale per item, the bundle price spread over its items. */
export const record = sellerMutation({
  permission: PERMISSION,
  args: {
    bundleId: v.id("bundles"),
    items: v.array(itemValidator),
    source: saleSourceValidator,
    customerId: v.optional(v.id("customers")),
    customerName: v.optional(v.string()),
    customerPhone: v.optional(v.string()),
    note: v.optional(v.string()),
    soldAt: v.number(),
    timeZone: v.optional(v.string()),
  },
  returns: v.array(v.id("salesRecords")),
  handler: async (ctx, args) => {
    const { shop, bundle } = await requireOwnBundle(ctx, args.bundleId);
    const now = Date.now();
    if (soldAtProblem(args.soldAt, now) !== null) fail("SALES_RECORD_DATE");
    if (noteProblem(args.note) !== null) fail("SALES_RECORD_NOTE");
    if (args.timeZone !== undefined && timeZoneProblem(args.timeZone) !== null) fail("TIME_ZONE_INVALID");
    const { candidates } = await candidatesFor(ctx, shop, bundle);
    const basket = priced(buildBasket(candidates, args.items, bundle));
    const customerId = await resolveSaleCustomer(ctx, shop, args, now);
    const zone = await zoneFor(ctx, shop, args.timeZone);
    const bundleKey = `${bundle._id}:${now}:${args.items.length}`;

    // What each item is charged: its share of its bundle, or its own price.
    const finals = basket.lines.map((l) => l.unit);
    for (let n = 0; n < basket.bundles; n++) {
      const idx = basket.lines.flatMap((l, i) => (l.bundle === n ? [i] : []));
      const shares = allocateBundle(idx.map((i) => basket.lines[i]!.unit), bundle.price);
      idx.forEach((i, k) => (finals[i] = shares[k]!));
    }

    const ids: Id<"salesRecords">[] = [];
    for (const [i, line] of basket.lines.entries()) {
      const product = (await ctx.db.get("products", line.productId as Id<"products">))!;
      const tracked = await piecesTracked(ctx, shop, product);
      const left = tracked ? takePieces(product.pieces ?? 0, 1) : null;
      if (left === "notEnough") fail("SALES_RECORD_STOCK");
      const inBundle = line.bundle !== null;
      const salePrice = bestSaleFor(product, await liveSalesFor(ctx, shop), shop.currency);
      const final = finals[i]!;
      const recordId = await ctx.db.insert("salesRecords", {
        shopId: shop._id,
        productId: product._id,
        productName: product.name,
        photoId: product.imageIds[0],
        category: product.category,
        size: line.size ?? undefined,
        color: line.color ?? undefined,
        currency: shop.currency,
        normalUnitPrice: product.price,
        finalUnitPrice: final,
        quantity: 1,
        total: final,
        discount: Math.max(0, product.price - final),
        unitCost: product.costPrice,
        offer: inBundle ? { kind: "bundle", name: bundle.name } : salePrice ? { kind: "sale", percent: discountPercent(product.price, salePrice.price) } : undefined,
        bundleId: inBundle ? `${bundleKey}:${line.bundle}` : undefined,
        bundleName: inBundle ? bundle.name : undefined,
        source: args.source,
        customerId: customerId ?? undefined,
        note: args.note?.trim() || undefined,
        soldAt: args.soldAt,
        day: localDay(args.soldAt, zone),
        markedSoldOut: false,
        status: "recorded",
        createdBy: ctx.user._id,
        updatedAt: now,
        version: 1,
      });
      ids.push(recordId);
      const by = { byUserId: ctx.user._id, salesRecordId: recordId };
      if (left === null) await recordProductEvent(ctx, product, "sold", { at: now, ...by });
      else {
        const soldOut = await applyPieces(ctx, product, left, now, by, { kind: "sold", soldAt: args.soldAt });
        await ctx.db.patch("salesRecords", recordId, { piecesTaken: 1, markedSoldOut: soldOut });
        if (soldOut) await notifySoldOut(ctx, shop, product, now);
        else await notifyFewLeft(ctx, shop, product, left);
      }
    }
    await logShopActivity(ctx, shop, { actor: ctx.user, kind: "sale.recorded", targetId: ids[0], targetLabel: bundle.name });
    return ids;
  },
});
