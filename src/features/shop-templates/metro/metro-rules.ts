import type { Category } from "../../../../convex/lib/catalog"
import { categoryTiles } from "../page-rules"

/**
 * Metro's data rules (pure, tested): which categories get a tile and which
 * product is the offer's spotlight. Real data only; nothing is invented.
 */

/** The product on sale with the biggest saving (ties: the first, i.e. newest), never a sold-out one; null if none. */
export function offerSpotlight<P extends { soldOut: boolean; sale?: { original: number; price: number } | null }>(products: readonly P[]): P | null {
  let best: P | null = null
  for (const p of products) {
    if (!p.sale || p.soldOut) continue
    if (!best?.sale || p.sale.original - p.sale.price > best.sale.original - best.sale.price) best = p
  }
  return best
}

/** One of Metro's promo tiles: a real Offer (with its discount) or a category (no discount). */
export type PromoTile =
  | { kind: "offer"; key: string; name: string; percent: number; coverUrl: string | null; href: string }
  | { kind: "category"; key: string; category: Category; coverUrl: string; href: string }

export const PROMO_TILES_MAX = 3

/**
 * Metro's promo tiles (the original's "Up to X%" mosaic): live Offers
 * first (`offerTiles`: biggest discount first), then the biggest
 * categories with a photo, not repeating an offer's category; at most 3.
 * "Up to X%" is only ever drawn for offer tiles. Empty = no section.
 */
export function promoTiles(
  /** Where filter links go (`catalogPath`). */
  base: string,
  offers: readonly { name: string; percent: number; coverUrl: string | null; link: { kind: "sale" } | { kind: "category"; category: Category } }[],
  products: readonly { category: Category; coverUrl: string | null }[],
): PromoTile[] {
  const tiles: PromoTile[] = offers.slice(0, PROMO_TILES_MAX).map((offer, i) => ({
    kind: "offer",
    key: `offer-${i}`,
    name: offer.name,
    percent: offer.percent,
    coverUrl: offer.coverUrl,
    href: offer.link.kind === "category" ? `${base}?cat=${offer.link.category}#products` : `${base}?sale=1#products`,
  }))
  const used = new Set(offers.flatMap((o) => (o.link.kind === "category" ? [o.link.category] : [])))
  for (const tile of categoryTiles(products)) {
    if (tiles.length >= PROMO_TILES_MAX) break
    if (used.has(tile.category)) continue
    tiles.push({ kind: "category", key: `category-${tile.category}`, category: tile.category, coverUrl: tile.coverUrl, href: `${base}?cat=${tile.category}#products` })
  }
  return tiles
}

export { categoryTiles, heroItems, homeSections, mapLink, type HeroItem } from "../page-rules"
