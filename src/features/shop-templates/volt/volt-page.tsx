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
import type { TemplateMode, TemplateShop } from "../types"
import { VOLT_COLUMN, VOLT_FONTS, VOLT_HEAD } from "./fonts"
import { VoltFooter, VoltHeader, VoltLink, type VoltPage } from "./volt-chrome"

/** The dark title band at the top of the inner pages: the page's name over a "Home / Page" line, as the original's. */
export function VoltTitleBand({ slug, mode, title, trail, plain = false }: { slug: string; mode: TemplateMode; title: string; trail: { label: string; href?: string }[]; /** A paragraph, not the page's heading (the product page: its name is the heading). */ plain?: boolean }) {
  const Title = plain ? "p" : "h1"
  const t = useTranslations("TemplateShop.volt")
  return (
    <div className="bg-volt-ink px-3 py-12 text-center text-white @volt-lg/shop:py-[70px]">
      <Title className={cn("mb-3 text-4xl font-bold text-balance @volt-md/shop:text-5xl", VOLT_HEAD)}>{title}</Title>
      <nav aria-label={t("breadcrumb")}>
        <ol className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-base">
          <li>
            <VoltLink href={`/${slug}`} mode={mode} className="underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-white">
              {t("nav.home")}
            </VoltLink>
          </li>
          {trail.map((step, i) => (
            <li key={step.label} className="flex min-w-0 items-center gap-2">
              <span aria-hidden>/</span>
              {step.href ? (
                <VoltLink href={step.href} mode={mode} className="underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-white">
                  {step.label}
                </VoltLink>
              ) : (
                <span aria-current={i === trail.length - 1 ? "page" : undefined} className="truncate font-bold">
                  {step.label}
                </span>
              )}
            </li>
          ))}
        </ol>
      </nav>
    </div>
  )
}

/**
 * The frame of Volt's menu pages (Shop, About, Contact), as the original's:
 * the Promo bar, the header with the page marked, the title band, the page
 * and the footer.
 */
export function VoltPageFrame({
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
  current: Exclude<VoltPage, "home">
  crumb: string
  title: string
  sale?: PromoSaleSummary | null
  children: ReactNode
}) {
  const order: ShopOrder = { slug: shop.slug, currency, label: look.buttons.label, whatsappNumber: shop.whatsappNumber, demo: mode === "demo", preview: mode === "preview" }
  return (
    <ShopOrderProvider order={order}>
      <ShopLookScope look={look} className={cn("@container/shop flex min-h-full flex-1 flex-col bg-white text-volt-grey", VOLT_FONTS)}>
        <PromoBar bar={look.announcement} sale={sale} slug={shop.slug} saleHref={`/${shop.slug}/shop?sale=1#products`} preview={mode === "preview"} />
        <VoltHeader shop={shop} mode={mode} products={products} currency={currency} current={current} />
        <VoltTitleBand slug={shop.slug} mode={mode} title={title} trail={[{ label: crumb }]} />
        <main className="flex-1">{children}</main>
        <VoltFooter shop={shop} mode={mode} products={products} about={look.sections.about} />
      </ShopLookScope>
    </ShopOrderProvider>
  )
}

export { VOLT_COLUMN }
