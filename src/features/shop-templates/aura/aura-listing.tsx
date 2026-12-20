"use client"

import { useTranslations } from "next-intl"
import { useRouter } from "next/navigation"
import { useMemo } from "react"
import { shopFiltersToQuery } from "@/features/public/filters/shop-filters"
import { ShopSections } from "@/features/public/shop-sections"
import { ShopSkinProvider } from "@/features/public/shop-skin"
import type { TemplateListingProps } from "../types"
import { AuraPageTitle } from "./aura-chrome"
import { AuraFrame } from "./aura-page"
import { auraSkin } from "./aura-skin"

/**
 * Aura's Shop page (CLAUDE.md "Shop templates"): "All Products" and every
 * visible product in the original's grid. The original had no filters: the
 * shop's own filter row (categories, sort, Filters sheet) sits above it,
 * kept in the page link.
 */
export function AuraListing({ shop, look, currency, products, filters, access, sale, mode }: TemplateListingProps) {
  const t = useTranslations("TemplateShop.aura")
  const router = useRouter()
  const skin = useMemo(() => auraSkin(null, {}), [])
  const everything = useMemo(() => ({ ...look.sections, order: [{ id: "all" as const, on: true }] }), [look.sections])

  return (
    <AuraFrame shop={shop} look={look} currency={currency} products={products} mode={mode} search={access.panel} current="shop" sale={sale} className="pb-24">
      <AuraPageTitle
        heading={
          <span className="font-normal text-slate-500">
            {t("all")} <span className="font-medium text-slate-700">{t("products")}</span>
          </span>
        }
        // After a search, the original's arrow back to everything.
        back={filters.q ? { label: t("backToAll"), onClick: () => router.push(`/${shop.slug}/shop`) } : undefined}
      />
      <div id="products" className="scroll-mt-4">
        <ShopSkinProvider skin={skin}>
          <ShopSections
            // A link to other filters (the header's search, a footer category) starts over from them.
            key={shopFiltersToQuery(filters)}
            sections={everything}
            slug={shop.slug}
            currency={currency}
            products={products}
            filters={filters}
            access={access}
            syncUrl={mode === "live"}
          />
        </ShopSkinProvider>
      </div>
    </AuraFrame>
  )
}
