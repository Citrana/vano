"use client"

import { ChevronRightIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import Link from "next/link"
import type { ReactNode } from "react"
import { cn } from "cn"
import type { ResolvedLook } from "../../../../convex/lib/looks/resolve"
import type { Currency } from "../../../../convex/lib/money"
import { ShopOrderProvider, type ShopOrder } from "@/features/public/order-context"
import { PromoBar } from "@/features/public/promo-bar"
import type { GridItem } from "@/features/public/product-grid"
import { ShopLookScope } from "@/features/shop-looks/look-scope"
import type { PromoSaleSummary } from "../../../../convex/lib/looks/announcement"
import { usedCategories } from "../page-rules"
import type { TemplateMode, TemplateShop } from "../types"
import { METRO_FONTS, METRO_TITLE } from "./fonts"
import { METRO_COLUMN, MetroFooter, MetroHeader, type MetroPage } from "./metro-chrome"

/**
 * The frame of Metro's menu pages (Shop, About, Contact), as the original
 * template's: the header with the page marked, the big title with its
 * "Home › Page" trail, the page, then the footer.
 */
export function MetroPageFrame({
  shop,
  look,
  currency,
  products,
  mode,
  current,
  title,
  crumb,
  sale = null,
  subtitle,
  children,
}: {
  /** A short line under a smaller title, instead of the "Home › Page" trail. */
  subtitle?: string
  shop: TemplateShop
  look: ResolvedLook<string>
  currency: Currency
  products: GridItem[]
  mode: TemplateMode
  current: Exclude<MetroPage, "home">
  title: string
  crumb: string
  sale?: PromoSaleSummary | null
  children: ReactNode
}) {
  const t = useTranslations("TemplateShop.metro")
  const categories = usedCategories(shop.categories, products)
  const order: ShopOrder = { slug: shop.slug, currency, label: look.buttons.label, whatsappNumber: shop.whatsappNumber, demo: mode === "demo" }

  return (
    <ShopOrderProvider order={order}>
      <ShopLookScope look={look} className={cn("@container/shop flex min-h-full flex-1 flex-col bg-white text-primary", METRO_FONTS)}>
        <PromoBar bar={look.announcement} sale={sale} slug={shop.slug} saleHref={`/${shop.slug}/shop?sale=1#products`} />
        <MetroHeader shop={shop} mode={mode} categories={categories} products={products} currency={currency} current={current} />
        <main className={cn(METRO_COLUMN, "flex-1")}>
          <div className={cn("flex flex-col py-10", subtitle ? "gap-2" : "gap-3")}>
            <h1 className={cn(METRO_TITLE, "font-bold text-primary", subtitle ? "text-3xl @metro-md/shop:text-4xl" : "text-5xl")}>{title}</h1>
            {subtitle ? (
              <p className="max-w-[600px] text-base text-pretty text-metro-light">{subtitle}</p>
            ) : (
              <nav aria-label={t("breadcrumb")}>
                <ol className="flex items-center text-sm text-metro-light">
                  <li>
                    <Link href={`/${shop.slug}`} className="hover:text-primary hover:underline">
                      {t("nav.home")}
                    </Link>
                  </li>
                  <li aria-hidden className="px-1">
                    <ChevronRightIcon className="size-4" />
                  </li>
                  <li aria-current="page" className="font-semibold text-primary">
                    {crumb}
                  </li>
                </ol>
              </nav>
            )}
          </div>
          {children}
        </main>
        <MetroFooter shop={shop} mode={mode} categories={categories} about={look.sections.about} />
      </ShopLookScope>
    </ShopOrderProvider>
  )
}
