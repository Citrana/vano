"use client"

import type { Currency } from "../../../../convex/lib/money"
import type { FilterAccess } from "../../../../convex/lib/looks/filters"
import type { ResolvedLook } from "../../../../convex/lib/looks/resolve"
import { ShopLookScope } from "../look-scope"
import { TemplatePreview } from "@/features/shop-templates/editor/template-preview"
import type { TemplateShop } from "@/features/shop-templates/types"
import type { PreviewProduct, PreviewShop } from "./preview-body"
import { WideShopPage } from "./wide-shop-page"

/**
 * The shop on a computer: the page at 1280px, scaled down to the preview
 * column, so the seller can check the banner on a wide screen too. Inert.
 */
export function WidePreview({
  look,
  shop,
  currency,
  products,
  filters,
  label,
}: {
  look: ResolvedLook<string>
  shop: PreviewShop & Pick<TemplateShop, "whatsappNumber" | "categories">
  currency: Currency
  products: PreviewProduct[]
  /** The filter row to show (`filterAccess`); missing = none. */
  filters?: FilterAccess
  label: string
}) {
  return (
    <figure className="flex w-[320px] flex-col gap-2">
      <div className="overflow-hidden rounded-lg border bg-card">
        <div aria-hidden className="flex gap-1 border-b px-2 py-1.5">
          {[0, 1, 2].map((i) => (
            <span key={i} className="size-1.5 rounded-full bg-muted-foreground/40" />
          ))}
        </div>
        {look.template !== "classic" ? (
          // CLAUDE.md "Shop templates": another template draws its own page at 1280px.
          <div className="h-[230px] overflow-hidden">
            <TemplatePreview look={look} shop={shop} currency={currency} products={products} filters={filters} width="wide" zoomClassName="[zoom:0.25]" />
          </div>
        ) : (
          <ShopLookScope look={look} className="h-[230px] overflow-hidden">
            <div inert aria-hidden className="w-[1280px] [zoom:0.25]">
              <WideShopPage look={look} shop={shop} currency={currency} products={products} filters={filters} />
            </div>
          </ShopLookScope>
        )}
      </div>
      <figcaption className="text-center text-xs text-muted-foreground">{label}</figcaption>
    </figure>
  )
}
