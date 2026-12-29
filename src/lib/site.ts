import { QR_SOURCE } from "../../convex/lib/shopQr"

/** Absolute site origin for share links and OG metadata. */
export function siteUrl(): string {
  const fromEnv = process.env.NEXT_PUBLIC_SITE_URL
  if (fromEnv) return fromEnv.replace(/\/+$/, "")
  if (typeof window !== "undefined") return window.location.origin
  return "http://localhost:3000"
}

export function shopUrl(slug: string): string {
  return `${siteUrl()}/${slug}`
}

/** The link a QR code carries: the shop link plus the source tag counted as "Visits from QR". */
export function qrUrl(slug: string): string {
  return `${shopUrl(slug)}?src=${QR_SOURCE}`
}

/**
 * The shop link as shown on screen: `shopvano.com/shop-name` on a real domain,
 * the full local address in development. Copy and share use `shopUrl`.
 */
export function displayShopUrl(slug: string, origin: string = siteUrl()): string {
  const url = `${origin.replace(/\/+$/, "")}/${slug}`
  let host: string
  try {
    host = new URL(origin).hostname
  } catch {
    return url
  }
  const local = host === "localhost" || host === "127.0.0.1" || host === "0.0.0.0" || host.endsWith(".local")
  if (local) return url
  return url.replace(/^https?:\/\//, "").replace(/^www\./, "")
}

/**
 * The seller-only "Record a sale" link carried by the WhatsApp order
 * message: product, size, colour (key) and quantity pre-filled. It carries
 * no secret and no price: opening it needs a signed-in seller who may
 * record sales (the page switches to the right shop and the server checks
 * everything again).
 */
export function recordSaleUrl(
  slug: string,
  productId: string,
  options: { size?: string; color?: string; quantity?: number; code?: string } = {},
): string {
  const params = new URLSearchParams({ shop: slug, product: productId })
  if (options.size) params.set("size", options.size)
  if (options.color) params.set("color", options.color)
  params.set("qty", String(options.quantity ?? 1))
  if (options.code) params.set("code", options.code)
  return `${siteUrl()}/dashboard/sales/record?${params.toString()}`
}

/** A bundle's page on the shop: `/<slug>/bundles?bundle=<id>` (the link in the bundle WhatsApp message). */
export function bundleUrl(slug: string, bundleId: string): string {
  return `${siteUrl()}/${slug}/bundles?bundle=${encodeURIComponent(bundleId)}`
}

export function productUrl(slug: string, productId: string): string {
  return `${siteUrl()}/${slug}/${productId}`
}
