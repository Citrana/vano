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
import { promoTiles } from "../metro/metro-rules"
import { heroItems, homeSections } from "../page-rules"
import type { TemplateShopProps } from "../types"
import { VOLT_FONTS } from "./fonts"
import { VoltFooter, VoltHeader } from "./volt-chrome"
import { VoltBanners, VoltOfferCards, VoltStrip, VoltTabs } from "./volt-blocks"
import { VoltHero } from "./volt-hero"
import { OFFER_CARDS_MAX, sideCard } from "./volt-rules"
import { voltSkin } from "./volt-skin"

/**
 * The Volt template's shop page (CLAUDE.md "Shop templates",
 * docs/shop-templates.md), the original template's home page on real data:
 * - the Promo bar and the three-row header;
 * - the slider (`heroItems`) beside a product card (the seller's Spotlight, else
 *   the biggest saving), or a plain accent band;
 * - the seller's highlights;
 * - the sections in the seller's order: the two offer cards, the tabbed
 *   products, the two banners, New Arrivals (the card carousel), Featured,
 *   offers and the rest (every product and the filters are on the Shop page);
 * - the footer.
 * Every block hides when it has no data.
 */
export function VoltShop({ shop, look, currency, products, sale, bannerLinksToSale, barCountdown, mode, maxPerSection, spotlight, offers }: TemplateShopProps) {
  const t = useTranslations("TemplateShop.volt")
  const preview = mode === "preview"
  const catalog = catalogPath("volt", shop.slug)
  const order: ShopOrder = { slug: shop.slug, currency, label: look.buttons.label, whatsappNumber: shop.whatsappNumber, demo: mode === "demo", preview }
  const skin = useMemo(() => voltSkin((id) => t(`titles.${id}`)), [t])
  const items = heroItems(look)
  const card = sideCard(spotlight, look.spotlight?.title ?? null, products)
  const cards = promoTiles(catalog, offers ?? [], products).slice(0, OFFER_CARDS_MAX)

  return (
    <ShopSkinProvider skin={skin}>
      <ShopOrderProvider order={order}>
        <ShopLookScope look={look} className={cn("@container/shop flex min-h-full flex-1 flex-col bg-white text-volt-grey", VOLT_FONTS)}>
          <PromoBar bar={look.announcement} sale={sale} slug={shop.slug} saleHref={`${catalog}?sale=1#products`} preview={preview} />
          <BundleBanner slug={shop.slug} show={shop.hasBundles} mode={mode} />
          <VoltHeader shop={shop} mode={mode} products={products} currency={currency} current="home" />
          <VoltHero items={items} card={card} slug={shop.slug} base={catalog} currency={currency} saleRunning={sale !== null} bannerLinksToSale={bannerLinksToSale} mode={mode} />
          <VoltStrip highlights={look.highlights} />
          <main className="flex w-full flex-1 flex-col">
            <h1 className="sr-only">{shop.name}</h1>
            <div id="products" className="scroll-mt-4">
              <ShopSections
                // "All products" and the filters are on the Shop page.
                sections={homeSections(look.sections)}
                slug={shop.slug}
                currency={currency}
                products={products}
                maxPerSection={maxPerSection}
                saleEndsAt={barCountdown ? null : (sale?.endsAt ?? null)}
                blocks={{
                  promoTiles: <VoltOfferCards tiles={cards} mode={mode} />,
                  productTabs: <VoltTabs products={products} slug={shop.slug} currency={currency} mode={mode} />,
                  banners: <VoltBanners slug={shop.slug} banners={look.promoBanners} sale={sale} mode={mode} />,
                }}
              />
            </div>
          </main>
          <VoltFooter shop={shop} mode={mode} products={products} about={look.sections.about} />
        </ShopLookScope>
      </ShopOrderProvider>
    </ShopSkinProvider>
  )
}
