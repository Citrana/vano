"use client"

import { cn } from "cn"
import { NO_FILTER_ACCESS, type FilterAccess } from "../../../../convex/lib/looks/filters"
import type { ResolvedLook } from "../../../../convex/lib/looks/resolve"
import type { Currency } from "../../../../convex/lib/money"
import { NO_FILTERS } from "@/features/public/filters/shop-filters"
import type { GridItem } from "@/features/public/product-grid"
import { PREVIEW_MAX } from "@/features/shop-looks/editor/section-state"
import type { SpotlightProduct, TemplateShop } from "../types"
import { TEMPLATE_VIEWS } from "../views"

/** The spotlight band's product in a preview: the picked product among the preview's (no description there). */
function spotlightOf(look: ResolvedLook<string>, products: readonly GridItem[]): SpotlightProduct | null {
  const product = look.spotlight ? products.find((p) => p._id === look.spotlight?.productId) : undefined
  return product
    ? { _id: product._id, name: product.name, description: null, price: product.price, coverUrl: product.coverUrl, soldOut: product.soldOut, sale: product.sale ?? null }
    : null
}

/**
 * A template's shop page as a picture (CLAUDE.md "Shop templates"): the
 * template's own view in "preview" mode (inert, no live queries), drawn
 * at 375px ("phone") or 1280px ("wide") and scaled by `zoomClassName`.
 * The template lays itself out from the drawn width (`@container/shop`).
 * Null for Classic, whose previews are the existing look previews.
 */
export function TemplatePreview({
  look,
  shop,
  currency,
  products,
  filters,
  width,
  zoomClassName,
  className,
}: {
  look: ResolvedLook<string>
  shop: TemplateShop
  currency: Currency
  products: GridItem[]
  filters?: FilterAccess
  width: "phone" | "wide"
  zoomClassName: string
  className?: string
}) {
  const View = TEMPLATE_VIEWS[look.template].Shop
  if (!View) return null
  return (
    <div className={cn("size-full overflow-hidden bg-background", className)}>
      <div inert aria-hidden className={cn(width === "phone" ? "w-[375px]" : "w-[1280px]", zoomClassName)}>
        <View
          shop={shop}
          look={look}
          currency={currency}
          products={products}
          filters={NO_FILTERS}
          access={filters ?? NO_FILTER_ACCESS}
          sale={null}
          bannerLinksToSale={false}
          barCountdown={false}
          mode="preview"
          maxPerSection={PREVIEW_MAX}
          spotlight={spotlightOf(look, products)}
        />
      </div>
    </div>
  )
}
