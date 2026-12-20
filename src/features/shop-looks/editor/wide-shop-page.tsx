"use client"

import { useTranslations } from "next-intl"
import type { FilterAccess } from "../../../../convex/lib/looks/filters"
import type { ResolvedLook } from "../../../../convex/lib/looks/resolve"
import type { Currency } from "../../../../convex/lib/money"
import { ShopHeaderView } from "@/features/public/shop-header-view"
import { countryName } from "@/features/shop/countries"
import { profileLabelsFrom } from "../profile/labels"
import { SHOP_BANNER_EDGE, ShopBanner } from "../shop-banner"
import { PreviewAnnouncement, PreviewBody, type PreviewProduct, type PreviewShop } from "./preview-body"

/**
 * The Classic shop page's desktop layout as a picture: Promo bar, then
 * banner, header and grid on one left edge. Draw it 1280px wide inside a
 * `ShopLookScope`, inert and scaled (`WidePreview`, `/templates`).
 */
export function WideShopPage({
  look,
  shop,
  currency,
  products,
  filters,
}: {
  look: ResolvedLook<string>
  shop: PreviewShop
  currency: Currency
  products: PreviewProduct[]
  /** The filter row to show (`filterAccess`); missing = none. */
  filters?: FilterAccess
}) {
  const t = useTranslations("Public")
  const locationLabel =
    shop.city && shop.country ? t("location", { city: shop.city, country: countryName(shop.country, shop.language) }) : null
  const hasBanner = look.banner.kind !== "none"

  return (
    <>
      <PreviewAnnouncement look={look} shop={shop} />
      <div className={`mx-auto flex max-w-5xl flex-col gap-6 px-4 pb-10 ${hasBanner ? "pt-6" : "pt-10"}`}>
        <div className="flex flex-col">
          {hasBanner ? <ShopBanner banner={look.banner} sizing="desktop" priority={false} className={SHOP_BANNER_EDGE.desktop} /> : null}
          <ShopHeaderView
            shop={shop}
            locationLabel={locationLabel}
            labels={profileLabelsFrom(t)}
            profile={look.profile}
            onBanner={hasBanner}
            sizing="desktop"
          />
        </div>
        <PreviewBody look={look} shop={shop} currency={currency} products={products} filters={filters} columns="desktop" />
      </div>
    </>
  )
}
