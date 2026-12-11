"use client"

import type { ReactNode } from "react"
import { cn } from "cn"
import type { ResolvedLook } from "../../../../convex/lib/looks/resolve"
import type { Currency } from "../../../../convex/lib/money"
import type { PromoSaleSummary } from "../../../../convex/lib/looks/announcement"
import { ShopOrderProvider, type ShopOrder } from "@/features/public/order-context"
import { PromoBar } from "@/features/public/promo-bar"
import type { GridItem } from "@/features/public/product-grid"
import { ShopLookScope } from "@/features/shop-looks/look-scope"
import { usedCategories } from "../page-rules"
import type { TemplateMode, TemplateShop } from "../types"
import { AURA_COLUMN, AURA_GUTTER, AuraFooter, AuraHeader, type AuraPage } from "./aura-chrome"
import { AURA_ROOT } from "./aura-shop"

/** The frame of Aura's inner pages (Shop, About, Contact, product): header, the page in the column, footer. */
export function AuraFrame({
  shop,
  look,
  currency,
  products,
  mode,
  search,
  current = null,
  sale = null,
  className,
  children,
}: {
  shop: TemplateShop
  look: ResolvedLook<string>
  currency: Currency
  products: readonly GridItem[]
  mode: TemplateMode
  search: boolean
  current?: AuraPage | null
  sale?: PromoSaleSummary | null
  className?: string
  children: ReactNode
}) {
  const categories = usedCategories(shop.categories, products)
  const order: ShopOrder = { slug: shop.slug, currency, label: look.buttons.label, whatsappNumber: shop.whatsappNumber, demo: mode === "demo" }

  return (
    <ShopOrderProvider order={order}>
      <ShopLookScope look={look} className={AURA_ROOT}>
        <PromoBar bar={look.announcement} sale={sale} slug={shop.slug} saleHref={`/${shop.slug}/shop?sale=1`} />
        <AuraHeader shop={shop} mode={mode} search={search} current={current} />
        <main className={cn("w-full flex-1", AURA_GUTTER)}>
          <div className={cn(AURA_COLUMN, "min-h-[60vh]", className)}>{children}</div>
        </main>
        <AuraFooter shop={shop} mode={mode} categories={categories} about={look.sections.about} />
      </ShopLookScope>
    </ShopOrderProvider>
  )
}
