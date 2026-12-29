"use client"

import { useTranslations } from "next-intl"
import { useMemo } from "react"
import { cn } from "cn"
import { catalogPath } from "../../../../convex/lib/templates/registry"
import { ShopOrderProvider, type ShopOrder } from "@/features/public/order-context"
import { BundleBanner } from "@/features/public/bundle/bundle-banner"
import { PromoBar } from "@/features/public/promo-bar"
import { ShopSections } from "@/features/public/shop-sections"
import { ShopSkinProvider } from "@/features/public/shop-skin"
import { ShopLookScope } from "@/features/shop-looks/look-scope"
import { heroItems, homeSections, usedCategories } from "../page-rules"
import type { TemplateShopProps } from "../types"
import { EmberBanners, EmberCategoryTiles, EmberProductColumns } from "./ember-blocks"
import { EmberFooter, EmberHeader } from "./ember-chrome"
import { EmberHero } from "./ember-hero"
import { emberSkin } from "./ember-skin"
import { EMBER_COLUMN, EMBER_FONTS } from "./fonts"

/**
 * The Ember template's shop page (CLAUDE.md "Shop templates",
 * docs/shop-templates.md), the original template's third home page on real
 * data:
 * - the Promo bar, the header (over the slider when it shows slides only);
 * - the slider (`heroItems`), or a plain accent band;
 * - the sections in the seller's order: category tiles, banners with two
 *   products, Recent Products, Featured, offers, the three small columns
 *   (every product and the filters are on the Shop page);
 * - the footer.
 * Every block hides when it has no data.
 */
export function EmberShop({
  shop,
  look,
  currency,
  products,
  sale,
  bannerLinksToSale,
  barCountdown,
  mode,
  maxPerSection,
}: TemplateShopProps) {
  const t = useTranslations("TemplateShop.ember")
  const categories = usedCategories(shop.categories, products)
  const preview = mode === "preview"
  const catalog = catalogPath("ember", shop.slug)
  const order: ShopOrder = {
    slug: shop.slug,
    currency,
    label: look.buttons.label,
    whatsappNumber: shop.whatsappNumber,
    demo: mode === "demo",
    preview,
  }
  const skin = useMemo(() => emberSkin((id) => t(`titles.${id}`)), [t])
  const items = heroItems(look)
  // White header over the slider only when every slide is the seller's photo
  // (shaded by us); an event or shop banner keeps its own text clear below it.
  const overlay = items.length > 0 && items.every((item) => item.kind === "slide")

  return (
    <ShopSkinProvider skin={skin}>
      <ShopOrderProvider order={order}>
        <ShopLookScope look={look} className={cn("@container/shop flex min-h-full flex-1 flex-col bg-white text-foreground", EMBER_FONTS)}>
          <PromoBar bar={look.announcement} sale={sale} slug={shop.slug} saleHref={`${catalog}?sale=1#products`} preview={preview} />
          <BundleBanner slug={shop.slug} show={shop.hasBundles} mode={mode} />
          <div className="relative">
            <EmberHeader shop={shop} mode={mode} categories={categories} products={products} currency={currency} current="home" overlay={overlay} />
            {items.length > 0 ? (
              <EmberHero
                items={items}
                base={catalog}
                products={products}
                currency={currency}
                saleRunning={sale !== null}
                bannerLinksToSale={bannerLinksToSale}
                preview={preview}
              />
            ) : (
              <div aria-hidden className="h-40 w-full bg-primary @3xl/shop:h-56" />
            )}
          </div>
          <main className="flex w-full flex-1 flex-col">
            <h1 className="sr-only">{shop.name}</h1>
            <div id="products" className={cn(EMBER_COLUMN, "scroll-mt-4 pt-[60px]")}>
              <ShopSections
                // "All products" and the filters are on the Shop page.
                sections={homeSections(look.sections)}
                slug={shop.slug}
                currency={currency}
                products={products}
                maxPerSection={maxPerSection}
                saleEndsAt={barCountdown ? null : (sale?.endsAt ?? null)}
                blocks={{
                  categoryTiles: <EmberCategoryTiles slug={shop.slug} banners={look.promoBanners} products={products} saleRunning={sale !== null} mode={mode} />,
                  banners: <EmberBanners slug={shop.slug} banners={look.promoBanners} products={products} currency={currency} saleRunning={sale !== null} mode={mode} />,
                  productColumns: <EmberProductColumns slug={shop.slug} products={products} currency={currency} />,
                }}
              />
            </div>
          </main>
          <EmberFooter shop={shop} mode={mode} categories={categories} about={look.sections.about} />
        </ShopLookScope>
      </ShopOrderProvider>
    </ShopSkinProvider>
  )
}
