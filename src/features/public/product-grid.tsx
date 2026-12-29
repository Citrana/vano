"use client"

import type { ReactNode } from "react"
import type { Audience, Category, Condition } from "../../../convex/lib/catalog"
import type { Currency } from "../../../convex/lib/money"
import type { ProductLayout } from "../../../convex/lib/looks/sections"
import type { PublicSale } from "../../../convex/lib/sales/active"
import type { GridColumns } from "./product-layout"
import { BundleBadge, type BundleBadgeData } from "./bundle/bundle-badge"
import { ProductRow } from "./product-row"
import { useShopSkin } from "./shop-skin"

export type GridItem = {
  _id: string
  name: string
  price: number
  category: Category
  soldOut: boolean
  coverUrl: string | null
  sale?: PublicSale | null
  featured?: boolean
  fewLeft?: boolean
  backInStock?: boolean
  /** Every colour and size (`public.shopBySlug`): the filters use them, the card shows a few. */
  colors?: string[]
  sizes?: string[]
  /** Added in the last NEW_BADGE_DAYS (computed by the page). */
  isNew?: boolean
  /** Optional details: a badge (thrift) and shop filters. */
  condition?: Condition | null
  audience?: Audience | null
  /** The seller's product code, only for the WhatsApp message. */
  code?: string | null
  /** The start of the description, for templates whose cards show a line of it. */
  summary?: string | null
  /** When it was added (the visitor's "Newest" sort). */
  createdAt?: number
  /** Kept first in the mixed order (`public.shopBySlug`). */
  mixFirst?: boolean
  /** The live bundle covering it, shown as a chip under the card (CLAUDE.md "Bundles"). */
  bundle?: BundleBadgeData | null
}

/**
 * A list of product cards in the shop's layout: every section and the
 * filtered results draw with it (filters: `ShopFilterBar`). The card and
 * the grid come from the template (`useShopSkin`; Classic by default).
 */
export function ProductList({
  slug,
  currency,
  products,
  layout = "grid2",
  columns = "responsive",
  highlight = null,
  row = false,
}: {
  slug: string
  currency: Currency
  products: GridItem[]
  layout?: ProductLayout
  columns?: GridColumns
  /** A label every card shows (e.g. "Back in stock" in that section). */
  highlight?: string | null
  /** One sideways row (a carousel) instead of a grid: the template's choice (`ShopSkin.rowSections`). */
  row?: boolean
}) {
  const { Card, listClasses, Row = ProductRow } = useShopSkin()
  const classes = listClasses(layout, columns)
  const cards = products.map((p) => ({
    id: p._id,
    card: withBundle(
      p.bundle,
      <Card
        productId={p._id}
        href={`/${slug}/${p._id}`}
        name={p.name}
        price={p.price}
        currency={currency}
        soldOut={p.soldOut}
        coverUrl={p.coverUrl}
        sale={p.sale}
        fewLeft={p.fewLeft}
        colors={p.colors ?? []}
        sizes={p.sizes ?? []}
        isNew={p.isNew ?? false}
        condition={p.condition ?? null}
        productCode={p.code ?? null}
        category={p.category}
        summary={p.summary ?? null}
        highlight={highlight}
        size={classes.size}
      />,
    ),
  }))
  if (row) return <Row items={cards} />
  return (
    <ul className={classes.list}>
      {cards.map(({ id, card }) => (
        <li key={id}>{card}</li>
      ))}
    </ul>
  )
}

/**
 * A card with its bundle chip underneath ("3 for KSh 1,000"), for every
 * template (CLAUDE.md "Bundles"): the card keeps its own layout; a product
 * without a live bundle is drawn as it always was.
 */
function withBundle(bundle: BundleBadgeData | null | undefined, card: ReactNode): ReactNode {
  if (!bundle) return card
  return (
    <div className="flex h-full flex-col gap-1.5 [&>:first-child]:flex-1">
      {card}
      <BundleBadge bundle={bundle} className="self-start" />
    </div>
  )
}
