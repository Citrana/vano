import type { Category } from "../../../../convex/lib/catalog"
import { PROMO_PAIR_SLOTS } from "../../../../convex/lib/looks/promoBanners"
import type { ResolvedPromoBanner } from "../../../../convex/lib/looks/resolve"
import type { SlideTarget } from "../../../../convex/lib/looks/slides"
import type { PublicSale } from "../../../../convex/lib/sales/active"
import { usedCategories } from "../page-rules"
import type { SpotlightProduct } from "../types"

/** Volt's data rules (CLAUDE.md "Shop templates"). Real data only, pure and tested. */

type Product = {
  _id: string
  name: string
  price: number
  category: Category
  soldOut: boolean
  coverUrl: string | null
  featured?: boolean
  isNew?: boolean
  sale?: PublicSale | null
}

/** The home page's tabbed list shows this many products per tab. */
export const TABS_MAX = 8
/** The two offer cards under the slider. */
export const OFFER_CARDS_MAX = 2
/** "Related products" on the product page. */
export const RELATED_MAX = 4

/** The product on sale with the biggest saving, never a sold-out one (ties: the newest, i.e. the first). */
export function biggestSaving<P extends Pick<Product, "soldOut" | "sale">>(products: readonly P[]): P | null {
  let best: P | null = null
  for (const p of products) {
    if (!p.sale || p.soldOut) continue
    if (!best?.sale || p.sale.original - p.sale.price > best.sale.original - best.sale.price) best = p
  }
  return best
}

export type SideCard = {
  id: string
  name: string
  price: number
  coverUrl: string
  sale: PublicSale | null
  category: Category | null
  /** The seller's own title for a picked product; null = the automatic one. */
  tag: string | null
}

/**
 * The card beside the slider (the original's product card): the product the
 * seller picked (the look's `spotlight`, only while visitors can see it),
 * else the product with the biggest saving, else nothing (the slider then
 * takes the whole width). A product without a photo is never shown.
 */
export function sideCard(spotlight: SpotlightProduct | null | undefined, title: string | null, products: readonly Product[]): SideCard | null {
  if (spotlight?.coverUrl && !spotlight.soldOut) {
    const category = products.find((p) => p._id === spotlight._id)?.category ?? null
    return { id: spotlight._id, name: spotlight.name, price: spotlight.price, coverUrl: spotlight.coverUrl, sale: spotlight.sale, category, tag: title }
  }
  const best = biggestSaving(products.filter((p) => p.coverUrl))
  if (!best?.coverUrl) return null
  return { id: best._id, name: best.name, price: best.price, coverUrl: best.coverUrl, sale: best.sale ?? null, category: best.category, tag: null }
}

export type TabKey = "all" | "new" | "featured" | "sale"
export type ProductTab<P> = { key: TabKey; items: P[] }

/**
 * The tabs of "Our Products": All, New Arrivals, Featured and On sale (in
 * place of the original's "Top Selling": nothing ranks sales). Products
 * come newest first; each tab shows at most `TABS_MAX`. A tab with nothing
 * in it isn't returned; no products = no tabs.
 */
export function productTabs<P extends Product>(products: readonly P[]): ProductTab<P>[] {
  const tabs: ProductTab<P>[] = [
    { key: "all", items: [...products] },
    { key: "new", items: products.filter((p) => p.isNew) },
    { key: "featured", items: products.filter((p) => p.featured) },
    { key: "sale", items: products.filter((p) => p.sale) },
  ]
  return tabs.filter((tab) => tab.items.length > 0).map((tab) => ({ ...tab, items: tab.items.slice(0, TABS_MAX) }))
}

/** A "sale" link opens every product while no sale runs. */
export const liveTarget = (target: SlideTarget, saleRunning: boolean): SlideTarget => (target.kind === "sale" && !saleRunning ? { kind: "all" } : target)

export type PairBanner =
  | { kind: "own"; slot: (typeof PROMO_PAIR_SLOTS)[number]; banner: ResolvedPromoBanner<string> & { image: string } }
  /** The running sale, drawn by the template when the seller set nothing for the right-hand banner. */
  | { kind: "sale"; percent: number }

/**
 * The two banners side by side: the seller's (a photo and a link each).
 * The right one, when the seller set none, is the running sale ("Get up to
 * X% off"), only while a sale runs. Nothing to show = none.
 */
export function pairBanners(banners: readonly ResolvedPromoBanner<string>[], sale: { percent: number } | null): PairBanner[] {
  const own = (slot: (typeof PROMO_PAIR_SLOTS)[number]): PairBanner[] => {
    const banner = banners.find((b) => b.slot === slot)
    return banner?.image ? [{ kind: "own", slot, banner: { ...banner, image: banner.image } }] : []
  }
  const right = own("bannerRight")
  return [...own("bannerLeft"), ...(right.length > 0 ? right : sale ? [{ kind: "sale" as const, percent: sale.percent }] : [])]
}

/** Categories with visible products and how many products each has (the original's "(5)"), in the shop's order. */
export function categoryCounts(shopCategories: readonly Category[] | undefined, products: readonly { category: Category }[]): { category: Category; count: number }[] {
  return usedCategories(shopCategories, products).map((category) => ({ category, count: products.filter((p) => p.category === category).length }))
}

/** Other products of the same category, not sold out first (products come newest first), at most `max`. */
export function relatedProducts<P extends Product>(products: readonly P[], product: { _id: string; category: Category }, max = RELATED_MAX): P[] {
  const same = products.filter((p) => p._id !== product._id && p.category === product.category)
  return [...same.filter((p) => !p.soldOut), ...same.filter((p) => p.soldOut)].slice(0, max)
}

/** What a "Save $48.00" tag says: the real difference between the normal and the sale price. */
export const saving = (sale: Pick<PublicSale, "original" | "price">): number => Math.max(0, sale.original - sale.price)
