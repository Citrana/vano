"use client"

import { useTranslations } from "next-intl"
import { useId, useState, type ReactNode } from "react"
import { cn } from "cn"
import { catalogPath } from "../../../../convex/lib/templates/registry"
import { ConditionTag } from "@/features/public/condition-tag"
import { ShopOrderProvider, type ShopOrder } from "@/features/public/order-context"
import { OrderPanel } from "@/features/public/order-panel"
import { ProductGallery } from "@/features/public/product-gallery"
import { PromoBar } from "@/features/public/promo-bar"
import { hasShopInfo, ShopInfoDetails } from "@/features/public/shop-info"
import { ShopLookScope } from "@/features/shop-looks/look-scope"
import { promoSaleSummary } from "../../../../convex/lib/looks/announcement"
import type { TemplateProductProps } from "../product-types"
import { VOLT_COLUMN, VOLT_FONTS, VOLT_HEAD } from "./fonts"
import { VoltFooter, VoltHeader, VoltLink } from "./volt-chrome"
import { VoltCard, voltCardProps } from "./volt-card"
import { VoltTitleBand } from "./volt-page"
import { categoryCounts, relatedProducts } from "./volt-rules"
import { FeaturedList, SaleBanner, SideGroup } from "./volt-sidebar"

/**
 * The Volt template's product page. The download has no product page, so it
 * is drawn from the original's preview picture and its product styles with
 * the same parts: the header, the title band, the left column (categories,
 * featured products, the sale banner), the photos (every photo whole,
 * thumbnails below) beside the name, price, stock labels and the Order on
 * WhatsApp panel (a fixed bar on phones), then Description / Shop info tabs
 * and related products. Ratings, quantity, reviews, the comment form and
 * tags of the original are left out.
 */
export function VoltProduct({ shop, look, product, categories, products, mode }: TemplateProductProps) {
  const t = useTranslations("Public")
  const tc = useTranslations("Categories")
  const tv = useTranslations("TemplateShop.volt")
  const catalog = catalogPath("volt", shop.slug)
  const info = { openingHours: shop.openingHours ?? null, deliveryAreas: shop.deliveryAreas ?? null, socials: shop.socials ?? {} }
  const showInfo = look.sections.about && hasShopInfo(info)
  const related = relatedProducts(products, product)
  const sale = promoSaleSummary(products)
  const order: ShopOrder = { slug: shop.slug, currency: shop.currency, label: look.buttons.label, whatsappNumber: shop.whatsappNumber, demo: mode === "demo" }
  const counts = categoryCounts(categories, products)

  const pills = (
    <div className="flex flex-col gap-3">
      {product.soldOut || product.fewLeft || product.condition ? (
        <div className="flex flex-wrap items-center gap-2.5">
          {product.soldOut ? (
            <span className="rounded-full bg-volt-ink px-3 py-1.5 text-sm text-white">{t("soldOut")}</span>
          ) : product.fewLeft ? (
            <span className="rounded-full bg-primary px-3 py-1.5 text-sm text-primary-foreground">{t("fewLeft")}</span>
          ) : null}
          {product.condition ? <ConditionTag label={t(`conditions.${product.condition}`)} /> : null}
        </div>
      ) : null}
      {product.description ? <p className="line-clamp-3 text-base leading-7 whitespace-pre-line">{product.description}</p> : null}
    </div>
  )

  return (
    <ShopOrderProvider order={order}>
      <ShopLookScope look={look} className={cn("@container/shop flex min-h-full flex-1 flex-col bg-white text-volt-grey", VOLT_FONTS)}>
        <PromoBar bar={look.announcement} sale={sale} slug={shop.slug} saleHref={`${catalog}?sale=1#products`} />
        <VoltHeader shop={shop} mode={mode} products={products} currency={shop.currency} />
        <VoltTitleBand slug={shop.slug} mode={mode} plain title={tv("productTitle")} trail={[{ label: tc(product.category), href: `${catalog}?cat=${product.category}#products` }, { label: product.name }]} />
        {/* Phones: room at the bottom for the fixed order bar (OrderPanel). */}
        <main className={cn(VOLT_COLUMN, "flex-1 py-12 pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:pb-12")}>
          <div className="grid gap-8 @volt-lg/shop:grid-cols-[minmax(0,1fr)_3fr]">
            <aside aria-label={tv("sidebarLabel")} className="hidden @volt-lg/shop:block">
              {counts.length > 0 ? (
                <SideGroup title={tv("groups.category")}>
                  <ul>
                    {counts.map(({ category, count }) => (
                      <li key={category}>
                        <VoltLink
                          href={`${catalog}?cat=${category}#products`}
                          mode={mode}
                          className={cn("flex min-h-11 items-center justify-between gap-2 text-base duration-300 hover:text-volt-ink", category === product.category ? "font-bold text-volt-ink" : "text-volt-grey")}
                        >
                          <span className="truncate">{tc(category)}</span>
                          <span className="text-sm">({count})</span>
                        </VoltLink>
                      </li>
                    ))}
                  </ul>
                </SideGroup>
              ) : null}
              <FeaturedList products={products} slug={shop.slug} currency={shop.currency} exclude={product._id} />
              <SaleBanner slug={shop.slug} percent={sale?.percent ?? null} mode={mode} />
            </aside>

            <div className="min-w-0">
              <div className="grid gap-8 @volt-xl/shop:grid-cols-2">
                <div className="min-w-0">
                  <ProductGallery images={product.imageUrls} name={product.name} />
                </div>
                <div className="flex min-w-0 flex-col gap-4">
                  <h1 className={cn("text-3xl leading-[1.2] font-medium text-balance text-volt-ink", VOLT_HEAD)}>{product.name}</h1>
                  <OrderPanel
                    slug={shop.slug}
                    whatsappNumber={shop.whatsappNumber}
                    currency={shop.currency}
                    product={product}
                    label={look.buttons.label}
                    demo={mode === "demo"}
                    afterPrice={pills}
                  />
                </div>
              </div>

              <Tabs
                tabs={[
                  ...(product.description ? [{ key: "description", label: tv("tabs.description"), body: <p className="text-base leading-7 whitespace-pre-line">{product.description}</p> }] : []),
                  ...(showInfo ? [{ key: "info", label: tv("tabs.info"), body: <ShopInfoDetails info={info} shopName={shop.name} /> }] : []),
                ]}
              />

              {related.length > 0 ? (
                <section aria-labelledby="volt-related" className="mt-16">
                  <h2 id="volt-related" className={cn("mb-8 text-[2.5rem] leading-[1.2] font-medium text-volt-ink", VOLT_HEAD)}>
                    {tv("related")}
                  </h2>
                  <ul className="grid gap-6 @volt-md/shop:grid-cols-2 @volt-xl/shop:grid-cols-4 volt-hover:pb-32">
                    {related.map((p) => (
                      <li key={p._id} className="min-w-0">
                        <VoltCard {...voltCardProps(p, shop.slug, shop.currency)} />
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
            </div>
          </div>
        </main>
        <VoltFooter shop={shop} mode={mode} products={products} about={look.sections.about} />
      </ShopLookScope>
    </ShopOrderProvider>
  )
}

/** The original's tabs: a bottom line with the current tab marked; nothing to show = no tabs. */
function Tabs({ tabs }: { tabs: { key: string; label: string; body: ReactNode }[] }) {
  const [picked, setPicked] = useState<string>()
  const id = useId()
  if (tabs.length === 0) return null
  const current = tabs.find((tab) => tab.key === picked) ?? tabs[0]
  return (
    <div className="mt-12">
      <div role="tablist" className="flex gap-2 border-b border-volt-line">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            id={`${id}-${tab.key}`}
            aria-selected={tab === current}
            aria-controls={`${id}-panel`}
            onClick={() => setPicked(tab.key)}
            className={cn(
              "-mb-px min-h-12 cursor-pointer border-b-2 px-4 text-lg focus-visible:outline-2 focus-visible:outline-ring",
              VOLT_HEAD,
              tab === current ? "border-volt-hot font-medium text-volt-ink" : "border-transparent text-volt-grey hover:text-volt-ink",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${current.key}`} className="pt-6">
        {current.body}
      </div>
    </div>
  )
}
