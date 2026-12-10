import type { Category } from "../../../../convex/lib/catalog"
import type { SectionsFacet } from "../../../../convex/lib/looks/sections"

/**
 * Metro's data rules (pure, tested): which categories get a tile and which
 * product is the offer's spotlight. Real data only; nothing is invented.
 */

/** Up to three categories with a photo, the biggest first (ties: the order products came in, newest first). */
export function categoryTiles(products: readonly { category: Category; coverUrl: string | null }[]): { category: Category; coverUrl: string }[] {
  const byCategory = new Map<Category, { count: number; coverUrl: string | null }>()
  for (const p of products) {
    const entry = byCategory.get(p.category) ?? { count: 0, coverUrl: null }
    entry.count += 1
    entry.coverUrl ??= p.coverUrl
    byCategory.set(p.category, entry)
  }
  return [...byCategory.entries()]
    .flatMap(([category, { count, coverUrl }]) => (coverUrl ? [{ category, coverUrl, count }] : []))
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)
    .map(({ category, coverUrl }) => ({ category, coverUrl }))
}

/** The product on sale with the biggest saving (ties: the first, i.e. newest), never a sold-out one; null if none. */
export function offerSpotlight<P extends { soldOut: boolean; sale?: { original: number; price: number } | null }>(products: readonly P[]): P | null {
  let best: P | null = null
  for (const p of products) {
    if (!p.sale || p.soldOut) continue
    if (!best?.sale || p.sale.original - p.sale.price > best.sale.original - best.sale.price) best = p
  }
  return best
}

type HeroBanner = { kind: string; text?: unknown }

/** One thing the hero shows: the live event banner, one of the seller's slides, or the shop's own banner. */
export type HeroItem<S, B> = { kind: "event"; banner: B } | { kind: "slide"; slide: S } | { kind: "banner"; banner: B }

/** A banner worth a slide of its own: a photo, an artwork or some text, not a bare colour gradient. */
const hasContent = (banner: HeroBanner) =>
  banner.kind === "photo" || banner.kind === "artwork" || (banner.kind === "gradient" && Boolean(banner.text))

/**
 * What Metro's hero slides through, in order: the event banner (while live
 * and in the plan: the resolved look only has it then), the seller's
 * slides, then the shop's own banner when it has something to show. A
 * banner that would be the only item shows whatever its kind. Empty = a
 * plain band. The same rule for the page and every preview.
 */
export function heroItems<S, B extends HeroBanner>(look: { banner: B; coveredBanner: B | null; slides: readonly S[] }): HeroItem<S, B>[] {
  const event = look.banner.kind === "event"
  const items: HeroItem<S, B>[] = event ? [{ kind: "event", banner: look.banner }] : []
  items.push(...look.slides.map((slide) => ({ kind: "slide" as const, slide })))
  const own = event ? look.coveredBanner : look.banner
  if (own && own.kind !== "none" && (items.length === 0 || hasContent(own))) items.push({ kind: "banner", banner: own })
  return items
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

/**
 * Metro's home page sections: "All products" is on the Shop page, so it's
 * switched off here. `buildShopSections` still shows it when nothing else
 * would, so the home page is never without products.
 */
export function homeSections(facet: SectionsFacet): SectionsFacet {
  return { ...facet, order: facet.order.map((entry) => (entry.id === "all" ? { ...entry, on: false } : entry)) }
}

/** Google Maps on the shop's place (Vano stores a city and country, no street address). */
export function mapLink(city: string, country: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${city}, ${country}`)}`
}
