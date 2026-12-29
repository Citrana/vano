"use client"

import { useTranslations } from "next-intl"
import { useMemo } from "react"
import { cn } from "cn"
import { ShopOrderProvider, type ShopOrder } from "@/features/public/order-context"
import { BundleBanner } from "@/features/public/bundle/bundle-banner"
import { PromoBar } from "@/features/public/promo-bar"
import { ShopSections } from "@/features/public/shop-sections"
import { ShopSkinProvider } from "@/features/public/shop-skin"
import { ShopLookScope } from "@/features/shop-looks/look-scope"
import { homeSections, usedCategories } from "../page-rules"
import type { TemplateShopProps } from "../types"
import { AURA_GUTTER, AuraFooter, AuraHeader } from "./aura-chrome"
import { AuraHero, AuraMarquee } from "./aura-hero"
import { auraSkin } from "./aura-skin"
import { AuraSpecs } from "./aura-specs"
import { AURA_FONT } from "./fonts"

/** The classes of Aura's page root (every page of the template). */
export const AURA_ROOT = cn("@container/shop flex min-h-full flex-1 flex-col bg-white text-slate-800", AURA_FONT)

/**
 * The Aura template's shop page (CLAUDE.md "Shop templates",
 * docs/shop-templates.md), the original template's home page on real data:
 * the Promo bar, the header, the three hero cards and the category ribbon,
 * the seller's sections (Latest Products, Featured, offers, back in stock),
 * "Our Specifications" (the highlights) and the footer. Every block hides
 * when it has no data. Layout follows the page's width (`@container/shop`).
 */
export function AuraShop({
  shop,
  look,
  currency,
  products,
  access,
  sale,
  bannerLinksToSale,
  barCountdown,
  mode,
  maxPerSection,
}: TemplateShopProps) {
  const t = useTranslations("TemplateShop.aura")
  const categories = usedCategories(shop.categories, products)
  const preview = mode === "preview"
  const order: ShopOrder = { slug: shop.slug, currency, label: look.buttons.label, whatsappNumber: shop.whatsappNumber, demo: mode === "demo", preview }
  const skin = useMemo(
    () =>
      auraSkin(preview ? null : shop.slug, {
        newArrivals: t("sections.newArrivals"),
        featured: t("sections.featured"),
        sale: t("sections.sale"),
        backInStock: t("sections.backInStock"),
      }),
    [t, preview, shop.slug],
  )

  return (
    <ShopSkinProvider skin={skin}>
      <ShopOrderProvider order={order}>
        <ShopLookScope look={look} className={AURA_ROOT}>
          <PromoBar bar={look.announcement} sale={sale} slug={shop.slug} saleHref={`/${shop.slug}/shop?sale=1`} preview={preview} />
          <BundleBanner slug={shop.slug} show={shop.hasBundles} mode={mode} />
          <AuraHeader shop={shop} mode={mode} search={access.panel} current="home" />
          <main className="flex w-full flex-1 flex-col">
            <h1 className="sr-only">{shop.name}</h1>
            <AuraHero
              cards={look.heroCards}
              banner={look.banner}
              products={products}
              slug={shop.slug}
              currency={currency}
              saleRunning={sale !== null}
              bannerLinksToSale={bannerLinksToSale}
              mode={mode}
            />
            <AuraMarquee categories={categories} slug={shop.slug} mode={mode} />
            <div id="products" className={cn("scroll-mt-4", AURA_GUTTER)}>
              <ShopSections
                // "All products" and the filters are on the Shop page.
                sections={homeSections(look.sections)}
                slug={shop.slug}
                currency={currency}
                products={products}
                maxPerSection={maxPerSection}
                saleEndsAt={barCountdown ? null : (sale?.endsAt ?? null)}
              />
            </div>
            <AuraSpecs highlights={look.highlights} />
          </main>
          <AuraFooter shop={shop} mode={mode} categories={categories} about={look.sections.about} />
        </ShopLookScope>
      </ShopOrderProvider>
    </ShopSkinProvider>
  )
}
