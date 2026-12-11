import { CATEGORY_KEYS, type Category } from "../../../../convex/lib/catalog"
import { PROMO_CARD_SLOTS, PROMO_TILE_SLOTS } from "../../../../convex/lib/looks/promoBanners"
import type { ResolvedPromoBanner } from "../../../../convex/lib/looks/resolve"
import type { SlideTarget } from "../../../../convex/lib/looks/slides"
import type { PublicSale } from "../../../../convex/lib/sales/active"
import { categoryTiles } from "../page-rules"

/** Ember's home page rules (CLAUDE.md "Shop templates"). Pure. */

/** The Featured section shows this many, then this many more per "Load More". */
export const EMBER_FEATURED_STEP = 8

const COLUMN_SIZE = 3
const BANNER_CARDS = 2

type Product = { featured?: boolean; fewLeft?: boolean; soldOut: boolean; sale?: PublicSale | null }

/** The two small cards beside the banners: Featured first, then the newest (the order given). */
export function bannerCards<P extends Product>(products: readonly P[]): P[] {
  const available = products.filter((p) => !p.soldOut)
  return [...available.filter((p) => p.featured), ...available.filter((p) => !p.featured)].slice(0, BANNER_CARDS)
}

export type EmberColumn<P> = { key: "offers" | "new" | "last"; items: P[] }

/**
 * The three small columns, in place of the original's "Special / Weekly /
 * Flash": on sale now, just added (products come newest first) and the last
 * pieces. Sold out products aren't listed; an empty column isn't returned.
 */
export function columnProducts<P extends Product>(products: readonly P[]): EmberColumn<P>[] {
  const available = products.filter((p) => !p.soldOut)
  const columns: EmberColumn<P>[] = [
    { key: "offers", items: available.filter((p) => p.sale).slice(0, COLUMN_SIZE) },
    { key: "new", items: available.slice(0, COLUMN_SIZE) },
    { key: "last", items: available.filter((p) => p.fewLeft).slice(0, COLUMN_SIZE) },
  ]
  return columns.filter((column) => column.items.length > 0)
}

type TileProduct = { category: Category; coverUrl: string | null; sale?: PublicSale | null }

export type EmberTile = {
  slot: (typeof PROMO_TILE_SLOTS)[number]
  /** Null = nothing to picture it with (a plain tile). */
  image: string | null
  focusX: number
  focusY: number
  /** The seller's title; null = the name of what it opens. */
  title: string | null
  target: SlideTarget
}

/** A "sale" link opens every product while no sale runs. */
export const liveTarget = (target: SlideTarget, saleRunning: boolean): SlideTarget =>
  target.kind === "sale" && !saleRunning ? { kind: "all" } : target

/**
 * The three tiles over the mosaic: the seller's where set, what's left empty
 * filled from the products. Without a link, a tile takes the next biggest
 * category the seller hasn't linked already; without a photo, the newest
 * photo of what it opens. A tile with neither a photo nor a product to show
 * is left out. Untouched, the row needs two categories to be worth showing.
 */
export function emberTiles(banners: readonly ResolvedPromoBanner<string>[], products: readonly TileProduct[], saleRunning: boolean): EmberTile[] {
  const own = PROMO_TILE_SLOTS.map((slot) => banners.find((b) => b.slot === slot))
  const linked = new Set(own.flatMap((b) => (b?.target?.kind === "category" ? [b.target.category] : [])))
  const automatic = categoryTiles(products, CATEGORY_KEYS.length).filter((a) => !linked.has(a.category))
  const photoOf = (target: SlideTarget) =>
    products.find((p) => p.coverUrl && (target.kind === "all" || (target.kind === "sale" ? Boolean(p.sale) : p.category === target.category)))?.coverUrl ?? null

  const tiles = PROMO_TILE_SLOTS.flatMap((slot, i): EmberTile[] => {
    const mine = own[i]
    let target = mine?.target ?? null
    if (!target) {
      const next = automatic.shift()
      if (next) target = { kind: "category", category: next.category }
      else if (mine) target = { kind: "all" }
      else return []
    }
    target = liveTarget(target, saleRunning)
    const image = mine?.image ?? photoOf(target)
    if (!image) return []
    return [{ slot, image, focusX: mine?.focusX ?? 50, focusY: mine?.focusY ?? 50, title: mine?.title ?? null, target }]
  })
  return own.some(Boolean) || tiles.length >= 2 ? tiles : []
}

export type EmberMosaicCard<P> =
  | { kind: "own"; slot: (typeof PROMO_CARD_SLOTS)[number]; banner: ResolvedPromoBanner<string> & { image: string } }
  | { kind: "product"; product: P }

/** The two small cards beside the banners: the seller's, else a product (`bannerCards`). */
export function emberCards<P extends Product>(banners: readonly ResolvedPromoBanner<string>[], products: readonly P[]): EmberMosaicCard<P>[] {
  const fallback = bannerCards(products)
  return PROMO_CARD_SLOTS.flatMap((slot): EmberMosaicCard<P>[] => {
    const mine = banners.find((b) => b.slot === slot)
    if (mine?.image) return [{ kind: "own", slot, banner: { ...mine, image: mine.image } }]
    const product = fallback.shift()
    return product ? [{ kind: "product", product }] : []
  })
}
