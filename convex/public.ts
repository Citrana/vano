import { usedCategoriesOf, type Category } from "./lib/catalog";
import { hiddenUntilAccepted } from "./lib/assisted";
import { v } from "convex/values";
import { normalizeLegacyColors } from "./lib/colors";
import { TEMPLATES } from "./lib/templates/registry";
import type { Doc } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { getEntitlements, hasFeature, hiddenFromShop, shopProducts, visibleProductIds } from "./lib/entitlements";
import { filterAccess } from "./lib/looks/filters";
import { urlOf, urlsOf } from "./lib/images";
import { publicLookFor } from "./lib/looks/store";
import { readSettings } from "./lib/settings";
import { bestSaleFor, publicSale } from "./lib/sales/active";
import { liveSalesFor, saleForProduct } from "./lib/sales/store";
import { offerTiles } from "./lib/sales/offers";
import { codeFieldFor, evaluateCode, isWrongAttempt } from "./lib/discountCodes/active";
import { codeTextProblem, normalizeCode } from "./lib/discountCodes/code";
import { cleanVisitorId } from "./lib/discountCodes/rules";
import { codeByText, liveCodesFor, visibleProduct } from "./lib/discountCodes/store";
import { codeResultValidator, type CodeResult } from "./lib/discountCodes/validators";
import { rateLimiter } from "./lib/rateLimits";
import { bundleBadgeFor } from "./lib/bundles/active";
import { buildBasket, type BasketResult } from "./lib/bundles/basket";
import { dealSaving, isUsableDeal } from "./lib/bundles/deals";
import { eligibleProducts } from "./lib/bundles/rules";
import { liveBundlesFor } from "./lib/bundles/store";
import { basketItemValidator } from "./lib/bundles/validators";

/**
 * Unauthenticated reads for the public shop pages. They never return
 * `ownerId` or anything personal about the seller beyond what the seller
 * chose to publish (CLAUDE.md "Security & ownership").
 *
 * A suspended shop returns only `{ suspended: true, name, language }` so
 * the page can say "temporarily unavailable" in the shop's language —
 * no WhatsApp number, products or logo. Products hidden by an admin are
 * left out (and their page is a 404), and so are products over the shop's
 * plan limit (CLAUDE.md "Billing"); only the plan's number of photos per
 * product is shown. The shop's look is the published one only when the
 * plan includes `allLooks` (CLAUDE.md "Shop looks"), else the free look.
 */

function suspendedMarker(shop: Doc<"shops">) {
  return { suspended: true as const, name: shop.name, language: shop.language };
}

/** The categories of the products visitors can see (CLAUDE.md "Categories"). */
async function visibleCategories(ctx: QueryCtx, shop: Doc<"shops">): Promise<Category[]> {
  const products = await shopProducts(ctx, shop._id);
  const { limits } = await getEntitlements(ctx, shop);
  const visible = visibleProductIds(products, limits);
  return usedCategoriesOf(products.filter((p) => visible.has(p._id)));
}

const isSuspended = (shop: Doc<"shops">) => shop.status === "suspended";

/** `categories`: the ones the visible products use (computed when not given). */
async function publicShop(ctx: QueryCtx, shop: Doc<"shops">, categories?: Category[], deals?: readonly unknown[]) {
  return {
    _id: shop._id,
    name: shop.name,
    slug: shop.slug,
    currency: shop.currency,
    language: shop.language,
    categories: categories ?? (await visibleCategories(ctx, shop)),
    description: shop.description ?? null,
    /** About and contact (shown when the look's About switch is on, only the filled parts). */
    openingHours: shop.openingHours ?? null,
    deliveryAreas: shop.deliveryAreas ?? null,
    socials: {
      instagram: shop.socials?.instagram ?? null,
      tiktok: shop.socials?.tiktok ?? null,
      facebook: shop.socials?.facebook ?? null,
    },
    whatsappNumber: shop.whatsappNumber,
    city: shop.city,
    country: shop.country,
    logoUrl: await urlOf(ctx, shop.logoId),
    /** A live bundle can be taken (the menu link and the home banner show). */
    hasBundles: (deals ?? (await publicBundleDeals(ctx, shop))).length > 0,
    /** Whether the page mixes the product order on each visit (missing = on). */
    mixProducts: shop.mixProducts !== false,
    /** The published look, or the free look when the plan doesn't include it. Never the draft. */
    look: await publicLookFor(ctx, shop),
  };
}

/** The first line or so of a product's description for its card; null when it has none. */
const SUMMARY_MAX = 90;
function summaryOf(description: string | undefined): string | null {
  const line = (description ?? "").replace(/\s+/g, " ").trim();
  if (!line) return null;
  return line.length > SUMMARY_MAX ? `${line.slice(0, SUMMARY_MAX).trimEnd()}…` : line;
}

/** The shop of a link; null for an unknown one or one still waiting for its owner's answer (CLAUDE.md "Assisted shops"). */
async function shopFromSlug(ctx: QueryCtx, slug: string) {
  const shop = await ctx.db
    .query("shops")
    .withIndex("by_slug", (q) => q.eq("slug", slug.toLowerCase()))
    .unique();
  return shop && !hiddenUntilAccepted(shop) ? shop : null;
}

/**
 * An old shop link that still redirects (after an approved link change):
 * the shop's current link, or null. Nothing else about the shop.
 */
export const slugRedirect = query({
  args: { slug: v.string() },
  returns: v.union(v.null(), v.object({ slug: v.string() })),
  handler: async (ctx, { slug }) => {
    const redirect = await ctx.db
      .query("slugRedirects")
      .withIndex("by_fromSlug", (q) => q.eq("fromSlug", slug.toLowerCase()))
      .unique();
    if (!redirect) return null;
    const shop = await ctx.db.get("shops", redirect.shopId);
    return shop ? { slug: shop.slug } : null;
  },
});

/** Just the shop's public fields (no products), or null. Cheap existence check. */
export const shopBasics = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const shop = await shopFromSlug(ctx, slug);
    if (!shop) return null;
    if (isSuspended(shop)) return suspendedMarker(shop);
    return { suspended: false as const, ...(await publicShop(ctx, shop)) };
  },
});

/** The shop page: shop + its products (newest first). Null for an unknown slug. */
export const shopBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const shop = await shopFromSlug(ctx, slug);
    if (!shop) return null;
    if (isSuspended(shop)) return suspendedMarker(shop);
    const products = await shopProducts(ctx, shop._id);
    const { limits } = await getEntitlements(ctx, shop);
    // Hidden by an admin or over the plan limit: never shown.
    const visible = visibleProductIds(products, limits);
    const sales = await liveSalesFor(ctx, shop);
    const bundles = await liveBundlesFor(ctx, shop);
    const shown = products.filter((p) => visible.has(p._id));
    const bundleDeals = await publicBundleDeals(ctx, shop);
    const publicInfo = await publicShop(ctx, shop, usedCategoriesOf(shown), bundleDeals);
    const covers = await Promise.all(shown.map((p) => urlOf(ctx, p.imageIds[0])));
    const applied = shown.map((p) => bestSaleFor(p, sales, shop.currency));
    // CLAUDE.md "Shop templates": a template's spotlight band, only for a product visitors see.
    const spotlightIndex = publicInfo.look.spotlight ? shown.findIndex((p) => p._id === publicInfo.look.spotlight?.productId) : -1;
    const spotlightProduct = spotlightIndex >= 0 ? shown[spotlightIndex] : null;
    return {
      suspended: false as const,
      shop: publicInfo,
      /**
       * Which customer filters the page offers (CLAUDE.md "Shop looks"):
       * the look's setting, the visible product count and the
       * `shopFilters` plan feature. The page drops any other filter from
       * the link before rendering.
       */
      filters: filterAccess({
        mode: publicInfo.look.sections.filters,
        entitled: await hasFeature(ctx, shop, "shopFilters"),
        productCount: shown.length,
      }),
      /** The spotlight band's product (the look's `spotlight`, Metro), with its description; null = none shown. */
      spotlight: spotlightProduct
        ? {
            _id: spotlightProduct._id,
            name: spotlightProduct.name,
            description: spotlightProduct.description ?? null,
            price: spotlightProduct.price,
            coverUrl: covers[spotlightIndex],
            soldOut: spotlightProduct.soldOut,
            sale: publicSale(applied[spotlightIndex]),
          }
        : null,
      /** Bundles a visitor can take now (the Bundles page and the home banner). */
      bundleDeals,
      /** Live Offers as tiles (a template's promo tiles): name, biggest discount, a photo, where it leads. */
      offers: offerTiles(
        sales,
        shown.map((_, i) => ({ coverUrl: covers[i], applied: applied[i] })),
      ),
      products: await Promise.all(
        shown.map(async (p, i) => ({
          _id: p._id,
          name: p.name,
          price: p.price,
          category: p.category,
          soldOut: p.soldOut,
          /** The start of the description, for a template whose cards show a line of it. */
          summary: TEMPLATES[publicInfo.look.template].cardSummary ? summaryOf(p.description) : null,
          /** Section and label flags (CLAUDE.md "Shop looks"). */
          featured: p.featured === true,
          fewLeft: p.fewLeft === true && !p.soldOut,
          backInStock: p.backInStock === true && !p.soldOut,
          /** Every colour and size: the shop's filters need them; the card shows CARD_TAGS_MAX (the full description is on the product page). */
          colors: normalizeLegacyColors(p.colors),
          sizes: p.sizes,
          /** Optional details: a badge and shop filters. Never the cost price. */
          condition: p.condition ?? null,
          audience: p.audience ?? null,
          /** Kept first in the mixed order (only matters while the shop mixes). */
          mixFirst: p.mixFirstAt !== undefined,
          /** The seller's product code, only for the WhatsApp order message. */
          code: p.code ?? null,
          /** When it was added (the page shows "New" for NEW_BADGE_DAYS). */
          createdAt: p._creationTime,
          coverUrl: covers[i],
          sale: publicSale(applied[i]),
          /** The live bundle covering it ("3 for KSh 1,000"), else null. */
          bundle: bundleBadgeFor(p, bundles),
        })),
      ),
    };
  },
});

/**
 * The product page. `productId` is a plain string so a mistyped URL
 * returns null (→ 404) instead of failing validation. The product must
 * belong to the shop named in the URL.
 */
export const productForPage = query({
  args: { slug: v.string(), productId: v.string() },
  handler: async (ctx, { slug, productId }) => {
    const shop = await shopFromSlug(ctx, slug);
    if (!shop) return null;
    if (isSuspended(shop)) return suspendedMarker(shop);
    const id = ctx.db.normalizeId("products", productId);
    const product = id ? await ctx.db.get("products", id) : null;
    if (!product || product.shopId !== shop._id || hiddenFromShop(product)) return null;
    const { limits } = await getEntitlements(ctx, shop);
    if (!visibleProductIds(await shopProducts(ctx, shop._id), limits).has(product._id)) return null;
    return {
      suspended: false as const,
      shop: await publicShop(ctx, shop),
      product: {
        _id: product._id,
        name: product.name,
        price: product.price,
        category: product.category,
        description: product.description ?? null,
        sizes: product.sizes,
        colors: normalizeLegacyColors(product.colors),
        soldOut: product.soldOut,
        fewLeft: product.fewLeft === true && !product.soldOut,
        condition: product.condition ?? null,
        audience: product.audience ?? null,
        /** Only for the WhatsApp order message. */
        code: product.code ?? null,
        sale: publicSale(bestSaleFor(product, await liveSalesFor(ctx, shop), shop.currency)),
        bundle: bundleBadgeFor(product, await liveBundlesFor(ctx, shop)),
        /** Show "Have a discount code?" (a live code applies). Never the codes themselves. */
        codeField: codeFieldFor(product, await liveCodesFor(ctx, shop), shop.currency),
        imageUrls: await urlsOf(ctx, product.imageIds.slice(0, limits.photosPerProduct)),
      },
    };
  },
});

/**
 * A product's price right now, for the order button (CLAUDE.md "Sales"):
 * live, so the WhatsApp message uses the price at the moment the
 * customer taps, even on a page opened before a sale started or ended.
 * Null for an unknown, hidden or suspended product. `codeField` says
 * whether the discount code field shows (it disappears live when the
 * last code ends or the plan no longer includes codes). `soldOut` is live
 * too: the Order button turns off the moment the last piece sells.
 */
export const productPrice = query({
  args: { productId: v.string() },
  handler: async (ctx, { productId }) => {
    const id = ctx.db.normalizeId("products", productId);
    const product = id ? await ctx.db.get("products", id) : null;
    if (!product || hiddenFromShop(product)) return null;
    const shop = await ctx.db.get("shops", product.shopId);
    if (!shop || isSuspended(shop) || hiddenUntilAccepted(shop)) return null;
    return {
      price: product.price,
      soldOut: product.soldOut,
      sale: publicSale(bestSaleFor(product, await liveSalesFor(ctx, shop), shop.currency)),
      bundle: bundleBadgeFor(product, await liveBundlesFor(ctx, shop)),
      codeField: !product.soldOut && codeFieldFor(product, await liveCodesFor(ctx, shop), shop.currency),
    };
  },
});

/**
 * Live prices for every visible product of a shop, for the WhatsApp
 * buttons on the product cards (CLAUDE.md "Sales"): one subscription for
 * the whole page, so a card's message carries the price at tap time.
 * Null for an unknown or suspended shop. Prices and the live Sold out
 * state (the card's Order button turns off) — nothing else.
 */
export const shopPrices = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const shop = await shopFromSlug(ctx, slug);
    if (!shop || isSuspended(shop)) return null;
    const products = await shopProducts(ctx, shop._id);
    const { limits } = await getEntitlements(ctx, shop);
    const visible = visibleProductIds(products, limits);
    const sales = await liveSalesFor(ctx, shop);
    const bundles = await liveBundlesFor(ctx, shop);
    return products
      .filter((p) => visible.has(p._id))
      .map((p) => ({
        _id: p._id,
        price: p.price,
        soldOut: p.soldOut,
        sale: publicSale(bestSaleFor(p, sales, shop.currency)),
        bundle: bundleBadgeFor(p, bundles),
      }));
  },
});

type BundleShopData = {
  products: Doc<"products">[];
  visible: Set<Doc<"products">["_id"]>;
  sales: Doc<"sales">[];
  counted: boolean;
};

async function bundleShopData(ctx: QueryCtx, shop: Doc<"shops">): Promise<BundleShopData> {
  const products = await shopProducts(ctx, shop._id);
  const { limits } = await getEntitlements(ctx, shop);
  return {
    products,
    visible: visibleProductIds(products, limits),
    sales: await liveSalesFor(ctx, shop),
    counted: await hasFeature(ctx, shop, "stockManagement"),
  };
}

/**
 * The products of a bundle's group a visitor can order (visible, in stock),
 * with what each costs alone (the sale price when one runs).
 */
function bundleMembers(shop: Doc<"shops">, bundle: Doc<"bundles">, data: BundleShopData) {
  const members = eligibleProducts(
    bundle.group,
    data.products.filter((p) => data.visible.has(p._id) && !hiddenFromShop(p)),
  ).filter((p) => !data.counted || p.pieces === undefined || p.pieces > 0);
  const candidates = members.map((p) => ({
    _id: p._id as string,
    name: p.name,
    unit: bestSaleFor(p, data.sales, shop.currency)?.price ?? p.price,
    sizes: p.sizes,
    colors: normalizeLegacyColors(p.colors),
    pieces: data.counted && p.pieces !== undefined ? p.pieces : null,
  }));
  return { members, candidates };
}

/**
 * The bundles a visitor can take right now (CLAUDE.md "Bundles"): live, with
 * at least N products in stock and a saving above zero. Feeds the Bundles
 * page, the menu link and the home banner. Never an owner id or a code.
 */
async function publicBundleDeals(ctx: QueryCtx, shop: Doc<"shops">) {
  const bundles = await liveBundlesFor(ctx, shop);
  if (bundles.length === 0) return [];
  const data = await bundleShopData(ctx, shop);
  const out = [];
  for (const bundle of bundles) {
    const { members, candidates } = bundleMembers(shop, bundle, data);
    const units = candidates.map((c) => c.unit);
    if (!isUsableDeal(units, bundle.quantity, bundle.price)) continue;
    const covers: string[] = [];
    for (const p of members) {
      const url = await urlOf(ctx, p.imageIds[0]);
      if (url) covers.push(url);
      if (covers.length === 4) break;
    }
    out.push({
      id: bundle._id as string,
      name: bundle.name,
      quantity: bundle.quantity,
      price: bundle.price,
      saving: dealSaving(units, bundle.quantity, bundle.price),
      covers,
    });
  }
  return out;
}

/** The live bundle of a shop link and its members. Null for an unknown, ended or suspended one. */
async function bundleContext(ctx: QueryCtx, slug: string, bundleId: string) {
  const shop = await shopFromSlug(ctx, slug);
  if (!shop || isSuspended(shop)) return null;
  const id = ctx.db.normalizeId("bundles", bundleId);
  const bundle = id ? (await liveBundlesFor(ctx, shop)).find((b) => b._id === id) : undefined;
  if (!bundle) return null;
  const data = await bundleShopData(ctx, shop);
  const { members, candidates } = bundleMembers(shop, bundle, data);
  return { shop, bundle, members, candidates, limits: (await getEntitlements(ctx, shop)).limits };
}

/** The bundle's products with photos and options, for the "choose N" screen. Null = not available. */
export const bundleOffer = query({
  args: { slug: v.string(), bundleId: v.string() },
  handler: async (ctx, { slug, bundleId }) => {
    const found = await bundleContext(ctx, slug, bundleId);
    if (!found) return null;
    const { bundle, members, candidates, limits } = found;
    return {
      id: bundle._id as string,
      name: bundle.name,
      quantity: bundle.quantity,
      price: bundle.price,
      products: await Promise.all(
        members.map(async (p, i) => ({
          _id: p._id,
          name: p.name,
          description: p.description ?? null,
          price: p.price,
          /** What it costs alone right now (the sale price when one runs). */
          unit: candidates[i]!.unit,
          sizes: p.sizes,
          colors: candidates[i]!.colors,
          imageUrls: await urlsOf(ctx, p.imageIds.slice(0, limits.photosPerProduct)),
          code: p.code ?? null,
        })),
      ),
    };
  },
});

/**
 * Prices a visitor's bundle choice on the server (CLAUDE.md "Bundles"):
 * the browser sends only product ids, sizes and colours, one of each
 * product and at most N. `ready` = exactly N. A problem is returned, never
 * thrown (the screen shows a friendly note).
 */
export const bundleBasket = query({
  args: { slug: v.string(), bundleId: v.string(), items: v.array(basketItemValidator) },
  handler: async (ctx, { slug, bundleId, items }): Promise<BasketResult | { ok: false; problem: "unavailable" }> => {
    const found = await bundleContext(ctx, slug, bundleId);
    if (!found) return { ok: false, problem: "unavailable" };
    return buildBasket(found.candidates, items, found.bundle, { exact: true });
  },
});

const codeArgs = { productId: v.string(), code: v.string(), visitorId: v.string() };

/**
 * Tries a discount code on a product (CLAUDE.md "Discount codes"), with
 * the guessing limits: a visitor or shop out of wrong attempts gets
 * `tooMany` before the code is even read, and every wrong attempt costs
 * one from both buckets. Results are returned, never thrown, so the
 * count isn't rolled back. The price is computed here, never trusted from
 * the browser, and the best of the code and a running sale wins.
 */
async function tryCode(
  ctx: MutationCtx,
  args: { productId: string; code: string; visitorId: string },
  redeem: boolean,
): Promise<CodeResult> {
  const found = await visibleProduct(ctx, args.productId);
  if (!found) return { status: "invalid" };
  const { shop, product } = found;
  // A sold-out product can't be ordered, with or without a code.
  if (product.soldOut) return { status: "soldOut" };
  const visitorId = cleanVisitorId(args.visitorId);
  const visitorKey = `${shop._id}:${visitorId}`;
  const visitorLimit = await rateLimiter.check(ctx, "discountCodeVisitor", { key: visitorKey });
  const shopLimit = await rateLimiter.check(ctx, "discountCodeShop", { key: shop._id });
  if (!visitorLimit.ok || !shopLimit.ok) return { status: "tooMany" };

  const text = normalizeCode(args.code);
  const entitled = codeTextProblem(text) === null && (await hasFeature(ctx, shop, "discountCodes"));
  const code = entitled ? await codeByText(ctx, shop._id, text) : null;
  const used =
    code && redeem
      ? await ctx.db
          .query("discountCodeUses")
          .withIndex("by_codeId_and_visitorId_and_productId", (q) =>
            q.eq("codeId", code._id).eq("visitorId", visitorId).eq("productId", product._id),
          )
          .unique()
      : null;
  const now = Date.now();
  const sale = await saleForProduct(ctx, shop, product);
  const result = evaluateCode({ code, product, sale, currency: shop.currency, now, alreadyUsed: used !== null });

  if (isWrongAttempt(result)) {
    await rateLimiter.limit(ctx, "discountCodeVisitor", { key: visitorKey });
    await rateLimiter.limit(ctx, "discountCodeShop", { key: shop._id });
  }
  if (redeem && code && result.status === "applied" && used === null) {
    await ctx.db.insert("discountCodeUses", {
      codeId: code._id,
      shopId: shop._id,
      productId: product._id,
      visitorId,
      at: now,
    });
    const uses = code.uses + 1;
    const usedUp = code.maxUses !== undefined && uses >= code.maxUses;
    await ctx.db.patch("discountCodes", code._id, { uses, ...(usedUp ? { live: false } : {}) });
  }
  return result;
}

/** "Apply": checks a code on a product and returns the price with it. Counts nothing. */
export const checkDiscountCode = mutation({
  args: codeArgs,
  returns: codeResultValidator,
  handler: async (ctx, args) => await tryCode(ctx, args, false),
});

/**
 * The customer taps Order with a code: checked again at that moment, the
 * maximum enforced in this transaction and one use counted (once per
 * visitor and product). The result is the price for the WhatsApp message.
 */
export const redeemDiscountCode = mutation({
  args: codeArgs,
  returns: codeResultValidator,
  handler: async (ctx, args) => await tryCode(ctx, args, true),
});

/** Whether public sign-up is open (admin settings). Only a boolean. */
export const signupOpen = query({
  args: {},
  returns: v.boolean(),
  handler: async (ctx) => (await readSettings(ctx)).signupEnabled,
});

/**
 * The admin announcement (e.g. planned maintenance) for the public landing
 * page, in both languages, or null when none is set. Admin-written text
 * only — nothing personal.
 */
export const platformNotice = query({
  args: {},
  returns: v.union(v.null(), v.object({ en: v.string(), fr: v.string() })),
  handler: async (ctx) => (await readSettings(ctx)).announcement,
});
