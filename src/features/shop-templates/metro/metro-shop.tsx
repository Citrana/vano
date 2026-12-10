"use client"

import Link from "next/link"
import { useTranslations } from "next-intl"
import { useMemo } from "react"
import { cn } from "cn"
import type { Category } from "../../../../convex/lib/catalog"
import { shopFiltersToQuery } from "@/features/public/filters/shop-filters"
import { ShopOrderProvider, type ShopOrder } from "@/features/public/order-context"
import { PromoBar } from "@/features/public/promo-bar"
import { ShopSections } from "@/features/public/shop-sections"
import { ShopSkinProvider } from "@/features/public/shop-skin"
import { ShopLookScope } from "@/features/shop-looks/look-scope"
import { ShopBanner } from "@/features/shop-looks/shop-banner"
import type { TemplateShopProps } from "../types"
import { METRO_FONTS } from "./fonts"
import { MetroPromoTiles, MetroSpotlight, MetroStrip } from "./metro-blocks"
import { METRO_COLUMN, MetroFooter, MetroHeader } from "./metro-chrome"
import { MetroHero } from "./metro-hero"
import { heroItems, promoTiles } from "./metro-rules"
import { metroSkin } from "./metro-skin"

/** The categories that have visible products, in the shop's order. */
export function usedCategories(shopCategories: readonly Category[] | undefined, products: readonly { category: Category }[]): Category[] {
  const used = new Set(products.map((p) => p.category))
  const ordered = (shopCategories ?? []).filter((c) => used.has(c))
  return [...ordered, ...[...used].filter((c) => !ordered.includes(c))]
}

/**
 * The Metro template's shop page (CLAUDE.md "Shop templates",
 * docs/shop-templates.md), the original template's home page on real data:
 * - the Promo bar, then the two header bars;
 * - the hero (`heroItems`: the live event banner, the seller's slides and
 *   their banner sliding together; else a plain band), then the highlights strip;
 * - in the 1440px column, the sections in the seller's order: promo tiles,
 *   New Arrivals (carousel), Featured, the Spotlight band, Special Offers,
 *   then All products with the filters;
 * - the footer.
 * Every block hides when it has no data. Layout follows the page's width
 * through `@container/shop`, so the editor previews draw the same thing.
 */
export function MetroShop({
  shop,
  look,
  currency,
  products,
  filters,
  access,
  sale,
  bannerLinksToSale,
  barCountdown,
  mode,
  maxPerSection,
  spotlight = null,
  offers = [],
}: TemplateShopProps) {
  const t = useTranslations("Public")
  const tm = useTranslations("TemplateShop.metro")
  const categories = usedCategories(shop.categories, products)
  const preview = mode === "preview"
  const order: ShopOrder = {
    slug: shop.slug,
    currency,
    label: look.buttons.label,
    whatsappNumber: shop.whatsappNumber,
    demo: mode === "demo",
    preview,
  }
  const skin = useMemo(() => metroSkin({ newArrivals: tm("newArrivals"), featured: tm("featured"), sale: tm("specialOffers") }), [tm])

  // One rule (`heroItems`): the event banner, the slides and the shop's banner slide
  // together; a banner alone stays still; nothing = a plain band in the accent colour.
  const items = heroItems(look)
  const alone = items.length === 1 && items[0].kind !== "slide" ? items[0].banner : null
  const stillBanner = alone ? <ShopBanner banner={alone} priority={!preview} /> : null
  const hero =
    items.length === 0 ? (
      <div aria-hidden className="h-40 w-full bg-primary @3xl/shop:h-56" />
    ) : !alone ? (
      <MetroHero items={items} slug={shop.slug} salePercent={sale?.percent ?? null} bannerLinksToSale={bannerLinksToSale} preview={preview} />
    ) : alone.kind === "event" && bannerLinksToSale && !preview ? (
      <Link href={`/${shop.slug}?sale=1#products`} aria-label={t("seeSaleItems")} className="block focus-ring">
        {stillBanner}
      </Link>
    ) : (
      stillBanner
    )

  return (
    <ShopSkinProvider skin={skin}>
      <ShopOrderProvider order={order}>
        <ShopLookScope look={look} className={cn("@container/shop flex min-h-full flex-1 flex-col bg-white text-primary", METRO_FONTS)}>
          <PromoBar bar={look.announcement} sale={sale} slug={shop.slug} preview={preview} />
          <MetroHeader shop={shop} mode={mode} categories={categories} products={products} currency={currency} />
          <main className="flex w-full flex-1 flex-col">
            <h1 className="sr-only">{shop.name}</h1>
            {hero}
            <MetroStrip highlights={look.highlights} />
            {/* The original's promo mosaic always opened with 80px under the strip: the column keeps that space whatever comes first. */}
            <div id="products" className={cn(METRO_COLUMN, "scroll-mt-24 pt-20")}>
              <ShopSections
                // A link to other filters (the category menu, "View sale") starts over from them.
                key={shopFiltersToQuery(filters)}
                sections={look.sections}
                slug={shop.slug}
                currency={currency}
                products={products}
                filters={filters}
                access={access}
                syncUrl={mode === "live"}
                maxPerSection={maxPerSection}
                saleEndsAt={barCountdown ? null : (sale?.endsAt ?? null)}
                blocks={{
                  promoTiles: <MetroPromoTiles tiles={promoTiles(shop.slug, offers, products)} mode={mode} />,
                  spotlight: <MetroSpotlight slug={shop.slug} title={look.spotlight?.title ?? null} product={spotlight} mode={mode} />,
                }}
              />
            </div>
          </main>
          <MetroFooter shop={shop} mode={mode} categories={categories} about={look.sections.about} />
        </ShopLookScope>
      </ShopOrderProvider>
    </ShopSkinProvider>
  )
}
