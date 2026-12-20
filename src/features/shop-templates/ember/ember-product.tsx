"use client"

import { useTranslations } from "next-intl"
import { useId, useState } from "react"
import { cn } from "cn"
import { catalogPath } from "../../../../convex/lib/templates/registry"
import { ConditionTag } from "@/features/public/condition-tag"
import { ShopOrderProvider, type ShopOrder } from "@/features/public/order-context"
import { OrderPanel } from "@/features/public/order-panel"
import { ProductGallery } from "@/features/public/product-gallery"
import { hasShopInfo, ShopInfoDetails } from "@/features/public/shop-info"
import { ShopLookScope } from "@/features/shop-looks/look-scope"
import type { TemplateProductProps } from "../product-types"
import { EmberCard, emberCardProps } from "./ember-card"
import { EmberFooter, EmberHeader } from "./ember-chrome"
import { EmberBreadcrumb } from "./ember-page"
import { EMBER_COLUMN, EMBER_FONTS } from "./fonts"

/** At most this many products under "You may also like". */
const RELATED_MAX = 4

/**
 * The Ember template's product page (the original template's, CLAUDE.md
 * "Shop templates"): the header, a breadcrumb, the photos (every photo
 * whole, thumbnails below) beside the name, price, stock labels, short
 * text, colour and size, Order on WhatsApp and share (`OrderPanel`, a
 * fixed bar on phones); then Description / Shop info tabs and other
 * products of the same category. Ratings, quantity, wishlist, tags, stock
 * counts and product policies of the original are left out.
 */
export function EmberProduct({ shop, look, product, categories, products, mode }: TemplateProductProps) {
  const t = useTranslations("Public")
  const tc = useTranslations("Categories")
  const te = useTranslations("TemplateShop.ember")
  const info = { openingHours: shop.openingHours ?? null, deliveryAreas: shop.deliveryAreas ?? null, socials: shop.socials ?? {} }
  const showInfo = look.sections.about && hasShopInfo(info)
  const related = products.filter((p) => p._id !== product._id && p.category === product.category).slice(0, RELATED_MAX)
  const order: ShopOrder = { slug: shop.slug, currency: shop.currency, label: look.buttons.label, whatsappNumber: shop.whatsappNumber, demo: mode === "demo" }

  const pills = (
    <div className="flex flex-col gap-3">
      {product.soldOut || product.fewLeft || product.condition ? (
        <div className="flex flex-wrap items-center gap-2.5">
          {product.soldOut ? (
            <span className="rounded-full bg-ember-ink px-3 py-1.5 text-xs font-semibold text-white">{t("soldOut")}</span>
          ) : product.fewLeft ? (
            <span className="rounded-full bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary">{t("fewLeft")}</span>
          ) : null}
          {product.condition ? <ConditionTag label={t(`conditions.${product.condition}`)} /> : null}
        </div>
      ) : null}
      {product.description ? <p className="line-clamp-3 text-[13px] leading-6 whitespace-pre-line text-ember-grey">{product.description}</p> : null}
    </div>
  )

  return (
    <ShopOrderProvider order={order}>
      <ShopLookScope look={look} className={cn("@container/shop flex min-h-full flex-1 flex-col bg-white text-foreground", EMBER_FONTS)}>
        <EmberHeader shop={shop} mode={mode} categories={categories} products={products} currency={shop.currency} />
        {/* Phones: room at the bottom for the fixed order bar (OrderPanel). */}
        <main className={cn(EMBER_COLUMN, "flex-1 pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:pb-[60px]")}>
          <div className="grid gap-[30px] pt-[30px] @3xl/shop:grid-cols-12">
            <div className="min-w-0 @3xl/shop:col-span-5">
              <EmberBreadcrumbTrail slug={shop.slug} mode={mode} trail={[
                { label: tc(product.category), href: `${catalogPath("ember", shop.slug)}?cat=${product.category}#products` },
                { label: product.name },
              ]} />
              <ProductGallery images={product.imageUrls} name={product.name} />
            </div>
            <div className="flex min-w-0 flex-col gap-4 @3xl/shop:col-span-7">
              <h1 className="text-lg font-semibold text-balance">{product.name}</h1>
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
              ...(product.description
                ? [{ key: "description", label: te("tabs.description"), body: <p className="text-[13px] leading-6 whitespace-pre-line text-ember-grey">{product.description}</p> }]
                : []),
              ...(showInfo ? [{ key: "info", label: te("tabs.info"), body: <ShopInfoDetails info={info} shopName={shop.name} /> }] : []),
            ]}
          />

          {related.length > 0 ? (
            <section aria-labelledby="ember-related" className="mt-[60px]">
              <h2 id="ember-related" className="mb-[46px] text-center text-2xl font-semibold uppercase @3xl/shop:text-[28px]">
                {te("related")}
              </h2>
              <ul className="grid gap-[30px] @md/shop:grid-cols-2 @5xl/shop:grid-cols-4">
                {related.map((p) => (
                  <li key={p._id} className="min-w-0">
                    <EmberCard {...emberCardProps(p, shop.slug, shop.currency)} />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </main>
        <EmberFooter shop={shop} mode={mode} categories={categories} about={look.sections.about} />
      </ShopLookScope>
    </ShopOrderProvider>
  )
}

/** The product page's plain "Home - Category - Name" line. */
function EmberBreadcrumbTrail(props: Parameters<typeof EmberBreadcrumb>[0]) {
  return (
    <div className="-mt-[30px] [&_ol]:bg-transparent [&_ol]:px-0">
      <EmberBreadcrumb {...props} />
    </div>
  )
}

/** The original's uppercase tabs with an underline; nothing to show = no tabs. */
function Tabs({ tabs }: { tabs: { key: string; label: string; body: React.ReactNode }[] }) {
  const [picked, setPicked] = useState<string>()
  const id = useId()
  if (tabs.length === 0) return null
  const current = tabs.find((tab) => tab.key === picked) ?? tabs[0]
  return (
    <div className="mt-[60px]">
      <div role="tablist" className="flex gap-7 border-b-2 border-ember-line">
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
              "-mb-0.5 min-h-11 cursor-pointer border-b-2 text-sm font-bold uppercase focus-visible:outline-2 focus-visible:outline-ring",
              tab === current ? "border-ember-ink" : "border-transparent text-ember-grey hover:text-primary",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${current.key}`} className="pt-[30px]">
        {current.body}
      </div>
    </div>
  )
}
