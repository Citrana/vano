"use client"

import type { Category } from "../../../../convex/lib/catalog"
import type { FilterAccess } from "../../../../convex/lib/looks/filters"
import type { Currency } from "../../../../convex/lib/money"
import type { ResolvedLook } from "../../../../convex/lib/looks/resolve"
import type { SocialNetwork } from "../../../../convex/lib/shopInfo"
import { NO_FILTERS } from "@/features/public/filters/shop-filters"
import type { GridColumns } from "@/features/public/product-layout"
import { PromoBar } from "@/features/public/promo-bar"
import type { HeaderShop } from "@/features/public/shop-header-view"
import { ShopInfo } from "@/features/public/shop-info"
import { ShopSections } from "@/features/public/shop-sections"
import { PREVIEW_MAX } from "./section-state"

export type PreviewProduct = {
  _id: string
  name: string
  price: number
  category: Category
  soldOut: boolean
  coverUrl: string | null
  featured?: boolean
  fewLeft?: boolean
  backInStock?: boolean
}

/** The header's fields plus the About and contact details (Shop settings). */
export type PreviewShop = HeaderShop & {
  openingHours?: string | null
  deliveryAreas?: string | null
  socials?: Partial<Record<SocialNetwork, string | null | undefined>>
}

/** The saved Promo bar, inert (the previews; it's edited on the Sales page). */
export function PreviewAnnouncement({ look, shop }: { look: ResolvedLook<string>; shop: PreviewShop }) {
  return look.announcement ? <PromoBar bar={look.announcement} sale={null} slug={shop.slug} preview /> : null
}

/**
 * Below the header in the previews: the sections in the draft's order
 * and layout (each capped at PREVIEW_MAX cards), then the About and
 * contact block. The same components as the public page.
 */
export function PreviewBody({
  look,
  shop,
  currency,
  products,
  filters,
  columns,
}: {
  look: ResolvedLook<string>
  shop: PreviewShop
  currency: Currency
  products: PreviewProduct[]
  /** The filter row customers would see; missing = none. */
  filters?: FilterAccess
  columns: GridColumns
}) {
  return (
    <>
      <ShopSections
        sections={look.sections}
        products={products}
        slug={shop.slug}
        currency={currency}
        columns={columns}
        maxPerSection={PREVIEW_MAX}
        filters={filters ? NO_FILTERS : undefined}
        access={filters}
        order={{ slug: shop.slug, currency, label: look.buttons.label, preview: true }}
      />
      {look.sections.about ? (
        <ShopInfo
          shopName={shop.name}
          info={{
            openingHours: shop.openingHours ?? null,
            deliveryAreas: shop.deliveryAreas ?? null,
            socials: shop.socials ?? {},
          }}
        />
      ) : null}
    </>
  )
}
