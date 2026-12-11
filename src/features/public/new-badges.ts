import { isNewProduct } from "../../../convex/lib/looks/sections"

/**
 * Adds the "New" badge flag (`isNewProduct`) at the time the page is built.
 * The clock is read by the page (server, or a sample shop in the browser):
 * Convex queries never read it.
 */
export function withNewBadges<P extends { createdAt: number }>(products: readonly P[], now: number = Date.now()) {
  return products.map((p) => ({ ...p, isNew: isNewProduct(p.createdAt, now) }))
}
