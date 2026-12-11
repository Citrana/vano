"use client"

import { useEffect, useRef, useState } from "react"
import { ShopLookScope } from "@/features/shop-looks/look-scope"
import { WideShopPage } from "@/features/shop-looks/editor/wide-shop-page"
import { TemplatePreview } from "@/features/shop-templates/editor/template-preview"
import type { TemplateShopProps } from "@/features/shop-templates/types"

/** The width a template's desktop page is drawn at (`TemplatePreview`'s "wide"). */
const PAGE_WIDTH = 1280

/**
 * A template's card picture on `/templates`: the top of its own home page
 * on the sample shop, in the desktop layout, scaled to the card's width.
 * Drawn live (never a screenshot), inert, and only once the width is known.
 */
export function TemplateCardPreview({
  look,
  shop,
  currency,
  products,
  access,
  label,
}: Pick<TemplateShopProps, "look" | "shop" | "currency" | "products" | "access"> & { label: string }) {
  const frame = useRef<HTMLElement>(null)
  const [width, setWidth] = useState(0)

  useEffect(() => {
    const element = frame.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  return (
    <figure ref={frame} role="img" aria-label={label} className="relative aspect-[4/5] w-full overflow-hidden rounded-lg border bg-muted">
      {width > 0 ? (
        // The measured scale is data, not a style choice.
        <div inert aria-hidden className="absolute top-0 left-0" style={{ width: PAGE_WIDTH, zoom: width / PAGE_WIDTH }}>
          {look.template === "classic" ? (
            <ShopLookScope look={look} className="min-h-[1600px]">
              <WideShopPage look={look} shop={shop} currency={currency} products={products} filters={access} />
            </ShopLookScope>
          ) : (
            <TemplatePreview look={look} shop={shop} currency={currency} products={products} filters={access} width="wide" zoomClassName="" />
          )}
        </div>
      ) : null}
    </figure>
  )
}
