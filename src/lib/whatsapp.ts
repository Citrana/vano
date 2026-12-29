import { waDigits } from "../../convex/lib/phone"

/** Chat with a number, prefilled: https://wa.me/243812345678?text=… */
export function waChatLink(e164: string, text: string): string {
  return `https://wa.me/${waDigits(e164)}?text=${encodeURIComponent(text)}`
}

/** Share to any chat (the user picks the contact): https://wa.me/?text=… */
export function waShareLink(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}

type OrderT = (
  key:
    | "orderGreeting"
    | "orderProduct"
    | "orderPrice"
    | "orderSalePrice"
    | "orderSaleNote"
    | "orderCode"
    | "orderCodePrice"
    | "orderSize"
    | "orderColor"
    | "orderLink"
    | "orderRecord"
    | "orderRef",
  values?: Record<string, string>,
) => string

type OrderLines = {
  product: string
  /** What the customer pays (sale or code price when there is one). */
  price: string
  url: string
  size?: string
  color?: string
  /** The real normal price, when a sale or a code lowers it. */
  normalPrice?: string
  /** The discount code applied (CLAUDE.md "Discount codes"). */
  code?: string
  /** The seller's product code ("CLO-001"), so they know which item it is. */
  productCode?: string | null
  /** The seller-only "Sold? Record it" link (`recordSaleUrl`); never in demo messages. */
  recordUrl?: string
}

/**
 * The prefilled order message, in the shop's language (pass a translator
 * for the `Public` namespace in that language). On sale, it states the
 * sale price, the normal price and a "Sale" note; with a discount code,
 * the code, the price with it and the normal price, so the price agreed
 * is clear later (CLAUDE.md "Sales", "Discount codes").
 */
export function buildOrderMessage(t: OrderT, order: OrderLines): string {
  const priceLines =
    order.code && order.normalPrice
      ? [t("orderCode", { code: order.code }), t("orderCodePrice", { price: order.price, normal: order.normalPrice })]
      : order.normalPrice
        ? [t("orderSalePrice", { price: order.price, normal: order.normalPrice }), t("orderSaleNote")]
        : [t("orderPrice", { price: order.price })]
  return [
    t("orderGreeting"),
    t("orderProduct", { name: order.product }),
    order.productCode ? t("orderRef", { code: order.productCode }) : null,
    ...priceLines,
    order.size ? t("orderSize", { size: order.size }) : null,
    order.color ? t("orderColor", { color: order.color }) : null,
    t("orderLink", { url: order.url }),
    order.recordUrl ? t("orderRecord", { url: order.recordUrl }) : null,
  ]
    .filter((line): line is string => line !== null)
    .join("\n")
}

/**
 * The "Order on WhatsApp" link for a product, used by the product page and
 * the product cards (one message builder). On sale it carries the sale
 * price and the normal one; with a code, the code and both prices. `demo` (marketing demo shop) or no number:
 * a share link with the demo note, for any contact.
 */
export function orderHref(
  t: OrderT,
  order: OrderLines & {
    whatsappNumber?: string
    demo?: boolean
    demoNote: string
  },
): string {
  const message = buildOrderMessage(t, order.demo ? { ...order, recordUrl: undefined } : order)
  return order.demo || !order.whatsappNumber ? waShareLink(`${order.demoNote}\n\n${message}`) : waChatLink(order.whatsappNumber, message)
}

type BundleT = (
  key: "orderGreetingBundle" | "orderGreetingBundleNamed" | "orderBundle" | "orderBundleItem" | "orderBundleLoose" | "orderBundleTotal" | "orderBundleSave" | "orderLink",
  values?: Record<string, string>,
) => string

export type BundleOrderLine = {
  name: string
  size: string | null
  color: string | null
  /** The price alone, formatted (used for items outside a bundle). */
  unit: string
  /** 0-based bundle the item belongs to, null = pays its own price. */
  bundle: number | null
}

/**
 * The prefilled bundle order (CLAUDE.md "Bundles"): each full bundle with
 * its items and "Bundle: 3 items = KSh 1,000", the items that pay their own
 * price, the total (and what the customer saves). Every amount comes from
 * the server's `public.bundleBasket`, formatted by the caller.
 */
export function buildBundleMessage(
  t: BundleT,
  order: {
    lines: readonly BundleOrderLine[]
    bundles: number
    count: number
    bundlePrice: string
    total: string
    saving: string | null
    url: string
    /** The bundle's name (blank = none). */
    name?: string
  },
): string {
  const label = (l: BundleOrderLine) => [l.name, [l.size, l.color].filter(Boolean).join(", ")].filter(Boolean).join(" ")
  const name = order.name?.trim()
  const out: (string | null)[] = [name ? t("orderGreetingBundleNamed", { name }) : t("orderGreetingBundle")]
  for (let n = 0; n < order.bundles; n++) {
    out.push(t("orderBundle", { count: String(order.count), price: order.bundlePrice }))
    for (const l of order.lines) if (l.bundle === n) out.push(t("orderBundleItem", { item: label(l) }))
  }
  const loose = order.lines.filter((l) => l.bundle === null)
  if (loose.length > 0) {
    if (order.bundles > 0) out.push(t("orderBundleLoose"))
    for (const l of loose) out.push(t("orderBundleItem", { item: `${label(l)} — ${l.unit}` }))
  }
  out.push(t("orderBundleTotal", { total: order.total }))
  if (order.saving) out.push(t("orderBundleSave", { saving: order.saving }))
  out.push(t("orderLink", { url: order.url }))
  return out.filter((line): line is string => line !== null).join("\n")
}

/** The "Order on WhatsApp" link for a bundle basket (a share link in the demo or without a number). */
export function bundleOrderHref(
  message: string,
  order: { whatsappNumber?: string; demo?: boolean; demoNote: string },
): string {
  return order.demo || !order.whatsappNumber ? waShareLink(`${order.demoNote}\n\n${message}`) : waChatLink(order.whatsappNumber, message)
}
