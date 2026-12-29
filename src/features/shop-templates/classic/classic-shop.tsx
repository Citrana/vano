import { getTranslations } from "next-intl/server"
import Link from "next/link"
import { shopFiltersToQuery } from "@/features/public/filters/shop-filters"
import { BundleBanner } from "@/features/public/bundle/bundle-banner"
import { PromoBar } from "@/features/public/promo-bar"
import { ShopHeader } from "@/features/public/shop-header"
import { ShopInfo } from "@/features/public/shop-info"
import { ShopSections } from "@/features/public/shop-sections"
import { SHOP_BANNER_EDGE, ShopBanner } from "@/features/shop-looks/shop-banner"
import { ShopLookScope } from "@/features/shop-looks/look-scope"
import type { TemplateShopProps } from "../types"

/**
 * The Classic template's shop page (CLAUDE.md "Shop templates"): today's
 * page, the default for every shop. Promo bar, banner and header on one
 * left edge, the sections (`ShopSections`, Classic skin), About and contact.
 */
export async function ClassicShop({ shop, look, currency, products, filters, access, sale, bannerLinksToSale, barCountdown, mode }: TemplateShopProps) {
  const t = await getTranslations({ locale: shop.language, namespace: "Public" })
  const hasBanner = look.banner.kind !== "none"
  const banner = hasBanner ? <ShopBanner banner={look.banner} className={SHOP_BANNER_EDGE.responsive} /> : null
  const { sections, announcement } = look
  const info = {
    openingHours: shop.openingHours ?? null,
    deliveryAreas: shop.deliveryAreas ?? null,
    socials: shop.socials ?? {},
  }

  return (
    <ShopLookScope look={look} className="flex flex-1 flex-col">
      <PromoBar bar={announcement} sale={sale} slug={shop.slug} className="sticky top-0 z-30" />
      <BundleBanner slug={shop.slug} show={shop.hasBundles} mode={mode} />
      <main className={`mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 pb-10 ${hasBanner ? "md:pt-6" : "pt-6 md:pt-10"}`}>
        <div className="flex flex-col">
          {bannerLinksToSale ? (
            <Link href={`/${shop.slug}?sale=1#products`} aria-label={t("seeSaleItems")} className="block rounded-xl focus-ring">
              {banner}
            </Link>
          ) : (
            banner
          )}
          <ShopHeader shop={shop} profile={look.profile} onBanner={hasBanner} />
        </div>
        <div id="products" className="scroll-mt-16">
          <ShopSections
            // A link to other filters (e.g. "View sale") starts over from them.
            key={shopFiltersToQuery(filters)}
            sections={sections}
            slug={shop.slug}
            currency={currency}
            products={products}
            filters={filters}
            access={access}
            syncUrl={mode === "live"}
            saleEndsAt={barCountdown ? null : (sale?.endsAt ?? null)}
            order={{ slug: shop.slug, currency, label: look.buttons.label, whatsappNumber: shop.whatsappNumber, demo: mode === "demo" }}
          />
        </div>
        {sections.about ? <ShopInfo info={info} shopName={shop.name} /> : null}
      </main>
    </ShopLookScope>
  )
}
