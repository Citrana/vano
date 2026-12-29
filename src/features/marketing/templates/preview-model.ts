import type { Id } from "../../../../convex/_generated/dataModel"
import { filterAccess } from "../../../../convex/lib/looks/filters"
import { discountedPrice } from "../../../../convex/lib/sales/discount"
import type { TemplateId } from "../../../../convex/lib/templates/registry"
import type { ProductPage, ShopPage } from "@/features/public/data"
import { SAMPLE_SHOPS, type SampleProduct, type SampleShop } from "./samples"

/**
 * A sample shop in the shape the public queries return, so the previews go
 * through the same models and template pages as real shops
 * (`buildShopModel`, `buildProductModel`, `TEMPLATE_PAGES`).
 */

/** The preview's link base, used as the shop's slug so every template link stays inside the preview. */
export const previewSlug = (template: TemplateId) => `templates/${template}`

const DAY_MS = 24 * 60 * 60 * 1000

/** A sample sale ends a few days from now, so its countdown always runs. */
function saleOf(product: SampleProduct, shop: SampleShop, now: number) {
  if (!product.salePercent) return null
  const price = discountedPrice(product.price, { kind: "percent", value: product.salePercent }, shop.currency)
  if (price === null) return null
  return { price, original: product.price, percent: product.salePercent, endsAt: now + 3 * DAY_MS, countdown: true, badge: true, label: true }
}

function publicShopOf(slug: string, shop: SampleShop) {
  return {
    _id: `sample-${slug}` as Id<"shops">,
    name: shop.name,
    slug,
    currency: shop.currency,
    language: "en" as const,
    categories: shop.categories,
    hasBundles: false,
    description: shop.description,
    openingHours: shop.openingHours,
    deliveryAreas: shop.deliveryAreas,
    socials: { instagram: null, tiktok: null, facebook: null },
    /** No number on purpose: chat and order links open WhatsApp's own contact picker. */
    whatsappNumber: "",
    city: shop.city,
    country: shop.country,
    logoUrl: null,
    mixProducts: false,
    look: shop.look,
  }
}

/** Any sample shop (a template's or the demo shop) as a public shop page, with `slug` as its link base. */
export function sampleShopPage(shop: SampleShop, slug: string, now: number = Date.now()): ShopPage {
  const products = shop.products.map((p) => ({
    _id: p.id as Id<"products">,
    name: p.name,
    price: p.price,
    category: p.category,
    soldOut: p.soldOut === true,
    summary: p.description,
    featured: p.featured === true,
    fewLeft: p.fewLeft === true,
    backInStock: p.backInStock === true,
    colors: p.colors,
    sizes: p.sizes,
    condition: p.condition ?? null,
    audience: p.audience ?? null,
    code: null,
    mixFirst: false,
    // "New" is worked out from the age, like a real product's.
    createdAt: now - (p.isNew ? DAY_MS : 60 * DAY_MS),
    coverUrl: p.photos[0],
    sale: saleOf(p, shop, now),
    bundle: null,
  }))
  const spotlight = products.find((p) => p._id === shop.spotlight)
  return {
    suspended: false,
    shop: publicShopOf(slug, shop),
    bundleDeals: [],
    filters: filterAccess({ mode: shop.look.sections.filters, entitled: true, productCount: products.length }),
    spotlight: spotlight
      ? {
          _id: spotlight._id,
          name: spotlight.name,
          description: shop.products.find((p) => p.id === shop.spotlight)!.description,
          price: spotlight.price,
          coverUrl: spotlight.coverUrl,
          soldOut: spotlight.soldOut,
          sale: spotlight.sale,
        }
      : null,
    offers: shop.offers,
    products,
  }
}

export function sampleProductPage(shop: SampleShop, slug: string, productId: string, now: number = Date.now()): ProductPage | null {
  const product = shop.products.find((p) => p.id === productId)
  if (!product) return null
  return {
    suspended: false,
    shop: publicShopOf(slug, shop),
    product: {
      _id: product.id as Id<"products">,
      name: product.name,
      price: product.price,
      category: product.category,
      description: product.description,
      sizes: product.sizes,
      colors: product.colors,
      soldOut: product.soldOut === true,
      fewLeft: product.fewLeft === true && !product.soldOut,
      condition: product.condition ?? null,
      audience: product.audience ?? null,
      code: null,
      sale: saleOf(product, shop, now),
      bundle: null,
      codeField: false,
      imageUrls: product.photos,
    },
  }
}

export const previewShopPage = (template: TemplateId, now?: number): ShopPage => sampleShopPage(SAMPLE_SHOPS[template], previewSlug(template), now)

export const previewProductPage = (template: TemplateId, productId: string, now?: number): ProductPage | null =>
  sampleProductPage(SAMPLE_SHOPS[template], previewSlug(template), productId, now)
