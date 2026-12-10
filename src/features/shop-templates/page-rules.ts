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

/** Google Maps on the shop's place (Vano stores a city and country, no street address). */
export function mapLink(city: string, country: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${city}, ${country}`)}`
}
