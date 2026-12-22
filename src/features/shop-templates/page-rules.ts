import type { Category } from "../../../convex/lib/catalog"
import type { SectionsFacet } from "../../../convex/lib/looks/sections"

/** Rules shared by templates with their own Shop page (CLAUDE.md "Shop templates"). Pure. */

/** The categories that have visible products, in the shop's order. */
export function usedCategories(shopCategories: readonly Category[] | undefined, products: readonly { category: Category }[]): Category[] {
  const used = new Set(products.map((p) => p.category))
  const ordered = (shopCategories ?? []).filter((c) => used.has(c))
  return [...ordered, ...[...used].filter((c) => !ordered.includes(c))]
}

/**
 * The home page's sections when "All products" has its own Shop page: it's
 * switched off here. `buildShopSections` still shows it when nothing else
 * would, so the home page is never without products.
 */
export function homeSections(facet: SectionsFacet): SectionsFacet {
  return { ...facet, order: facet.order.map((entry) => (entry.id === "all" ? { ...entry, on: false } : entry)) }
}

/** Up to `max` (three) categories with a photo, the biggest first (ties: the order products came in, newest first). */
export function categoryTiles(products: readonly { category: Category; coverUrl: string | null }[], max = 3): { category: Category; coverUrl: string }[] {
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
    .slice(0, max)
    .map(({ category, coverUrl }) => ({ category, coverUrl }))
}

type HeroBanner = { kind: string; text?: unknown }

/** One thing a slider hero shows: the live event banner, one of the seller's slides, or the shop's own banner. */
export type HeroItem<S, B> = { kind: "event"; banner: B } | { kind: "slide"; slide: S } | { kind: "banner"; banner: B }

/** A banner worth a slide of its own: a photo, an artwork or some text, not a bare colour gradient. */
const hasContent = (banner: HeroBanner) =>
  banner.kind === "photo" || banner.kind === "artwork" || (banner.kind === "gradient" && Boolean(banner.text))

/**
 * What a slider hero shows, in order: the event banner (while live and in
 * the plan: the resolved look only has it then), the seller's slides, then
 * the shop's own banner when it has something to show. A banner that would
 * be the only item shows whatever its kind. Empty = a plain band. The same
 * rule for the page and every preview.
 */
export function heroItems<S, B extends HeroBanner>(look: { banner: B; coveredBanner: B | null; slides: readonly S[] }): HeroItem<S, B>[] {
  const event = look.banner.kind === "event"
  const items: HeroItem<S, B>[] = event ? [{ kind: "event", banner: look.banner }] : []
  items.push(...look.slides.map((slide) => ({ kind: "slide" as const, slide })))
  const own = event ? look.coveredBanner : look.banner
  if (own && own.kind !== "none" && (items.length === 0 || hasContent(own))) items.push({ kind: "banner", banner: own })
  return items
}

/** Google Maps on the shop's place (Shopvano stores a city and country, no street address). */
export function mapLink(city: string, country: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${city}, ${country}`)}`
}
