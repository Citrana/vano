"use client"

import { useTranslations } from "next-intl"
import type { ReactNode } from "react"
import { cn } from "cn"
import type { PromoSaleSummary } from "../../../../convex/lib/looks/announcement"
import type { ResolvedLook } from "../../../../convex/lib/looks/resolve"
import type { Currency } from "../../../../convex/lib/money"
import { ShopOrderProvider, type ShopOrder } from "@/features/public/order-context"
import type { GridItem } from "@/features/public/product-grid"
import { PromoBar } from "@/features/public/promo-bar"
import { ShopLookScope } from "@/features/shop-looks/look-scope"
import { usedCategories } from "../page-rules"
import type { TemplateMode, TemplateShop } from "../types"
import { EmberFooter, EmberHeader, EmberLink, type EmberPage } from "./ember-chrome"
import { EMBER_COLUMN, EMBER_FONTS } from "./fonts"

/** The grey "Home / Page" box at the top of the inner pages. */
export function EmberBreadcrumb({ slug, mode, trail }: { slug: string; mode: TemplateMode; trail: { label: string; href?: string }[] }) {
  const t = useTranslations("TemplateShop.ember")
  return (
    <nav aria-label={t("breadcrumb")} className="py-[30px]">
      <ol className="inline-flex max-w-full flex-wrap items-center gap-x-3 gap-y-1 bg-ember-faint px-5 py-3 text-xs">
        <li>
          <EmberLink href={`/${slug}`} mode={mode} className="font-semibold hover:text-primary">
            {t("nav.home")}
          </EmberLink>
        </li>
        {trail.map((step, i) => (
          <li key={step.label} className="flex min-w-0 items-center gap-3">
            <span aria-hidden className="text-ember-grey">
              /
            </span>
            {step.href ? (
              <EmberLink href={step.href} mode={mode} className="font-semibold hover:text-primary">
                {step.label}
              </EmberLink>
            ) : (
              <span aria-current={i === trail.length - 1 ? "page" : undefined} className="truncate text-primary">
                {step.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}

/**
 * The frame of Ember's menu pages (Shop, About, Contact), as the original's:
 * the white header with the page marked, the breadcrumb box, the page, then
 * the footer.
 */
export function EmberPageFrame({
  shop,
  look,
  currency,
  products,
  mode,
  current,
  crumb,
  title,
  sale = null,
  children,
}: {
  shop: TemplateShop
  look: ResolvedLook<string>
  currency: Currency
  products: GridItem[]
  mode: TemplateMode
  current: Exclude<EmberPage, "home">
  crumb: string
  /** The page's heading, read by screen readers (the original has none above its content). */
  title: string
  sale?: PromoSaleSummary | null
  children: ReactNode
}) {
  const categories = usedCategories(shop.categories, products)
  const order: ShopOrder = { slug: shop.slug, currency, label: look.buttons.label, whatsappNumber: shop.whatsappNumber, demo: mode === "demo" }

  return (
    <ShopOrderProvider order={order}>
      <ShopLookScope look={look} className={cn("@container/shop flex min-h-full flex-1 flex-col bg-white text-foreground", EMBER_FONTS)}>
        <PromoBar bar={look.announcement} sale={sale} slug={shop.slug} saleHref={`/${shop.slug}/shop?sale=1#products`} />
        <EmberHeader shop={shop} mode={mode} categories={categories} products={products} currency={currency} current={current} />
        <main className={cn(EMBER_COLUMN, "flex-1 pb-[60px]")}>
          <h1 className="sr-only">{title}</h1>
          <EmberBreadcrumb slug={shop.slug} mode={mode} trail={[{ label: crumb }]} />
          {children}
        </main>
        <EmberFooter shop={shop} mode={mode} categories={categories} about={look.sections.about} />
      </ShopLookScope>
    </ShopOrderProvider>
  )
}
