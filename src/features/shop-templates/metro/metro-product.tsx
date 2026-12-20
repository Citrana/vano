"use client"

import { ChevronRightIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import Link from "next/link"
import { cn } from "cn"
import { catalogPath } from "../../../../convex/lib/templates/registry"
import { ConditionTag } from "@/features/public/condition-tag"
import { ShopOrderProvider, type ShopOrder } from "@/features/public/order-context"
import { OrderPanel } from "@/features/public/order-panel"
import { ProductGallery } from "@/features/public/product-gallery"
import { ProductSection } from "@/features/public/product-section"
import { SalePrice } from "@/features/public/sale"
import { hasShopInfo, ShopInfoDetails } from "@/features/public/shop-info"
import type { TemplateProductProps } from "../product-types"
import { ShopLookScope } from "@/features/shop-looks/look-scope"
import { METRO_FONTS, METRO_TITLE } from "./fonts"
import { METRO_COLUMN, MetroFooter, MetroHeader } from "./metro-chrome"

/** At most this many products in the "On sale" sidebar. */
const ON_SALE_MAX = 5

/**
 * The Metro template's product page (CLAUDE.md "Shop templates"): the
 * header bars, a breadcrumb under the product's name in the big title
 * style, then one bordered card: the shop's other products on sale beside
 * it on wide screens (only while a sale runs), the photos (every photo
 * whole, thumbnails, tap for full size) and the details: category,
 * condition, Few left / Sold out, the price, sizes, colours, discount
 * code, Order on WhatsApp and share (`OrderPanel`, a fixed bar on phones),
 * then the description and shop info. Ratings, brand, stock and
 * shipping claims of the original design are left out (no such data).
 */
export function MetroProduct({ shop, look, product, onSale, categories, products, mode }: TemplateProductProps) {
  const t = useTranslations("Public")
  const tc = useTranslations("Categories")
  const tm = useTranslations("TemplateShop.metro")
  const info = { openingHours: shop.openingHours ?? null, deliveryAreas: shop.deliveryAreas ?? null, socials: shop.socials ?? {} }
  const showInfo = look.sections.about && hasShopInfo(info)
  const others = onSale.filter((p) => p._id !== product._id).slice(0, ON_SALE_MAX)
  const order: ShopOrder = { slug: shop.slug, currency: shop.currency, label: look.buttons.label, whatsappNumber: shop.whatsappNumber, demo: mode === "demo" }

  return (
    <ShopOrderProvider order={order}>
      <ShopLookScope look={look} className={cn("@container/shop flex min-h-full flex-1 flex-col bg-background text-foreground", METRO_FONTS)}>
        <MetroHeader shop={shop} mode={mode} categories={categories} products={products} currency={shop.currency} />
        {/* Phones: room at the bottom for the fixed order bar (OrderPanel). */}
        <main className={cn(METRO_COLUMN, "flex flex-1 flex-col pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:pb-20")}>
          <div className="flex flex-col gap-3 py-8 @3xl/shop:py-10">
            <nav aria-label={tm("breadcrumb")}>
              <ol className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
                <li>
                  <Link href={`/${shop.slug}`} className="hover:text-foreground hover:underline focus-ring">
                    {shop.name}
                  </Link>
                </li>
                <li aria-hidden>
                  <ChevronRightIcon className="size-4" />
                </li>
                <li>
                  <Link href={`${catalogPath("metro", shop.slug)}?cat=${product.category}#products`} className="font-semibold text-foreground hover:underline focus-ring">
                    {tc(product.category)}
                  </Link>
                </li>
              </ol>
            </nav>
            <h1 className={cn(METRO_TITLE, "text-3xl leading-tight font-bold tracking-tight text-balance @3xl/shop:text-5xl")}>{product.name}</h1>
          </div>

          <div
            className={cn(
              "grid gap-8 rounded-2xl border bg-card p-4 @3xl/shop:grid-cols-2 @3xl/shop:p-6",
              others.length > 0 ? "@7xl/shop:grid-cols-6" : "@7xl/shop:grid-cols-5",
            )}
          >
            {others.length > 0 ? (
              <aside aria-labelledby="metro-on-sale" className="hidden border-e pe-4 @7xl/shop:col-span-1 @7xl/shop:block">
                <h2 id="metro-on-sale" className={cn(METRO_TITLE, "mb-5 text-lg font-semibold underline decoration-1 underline-offset-4")}>
                  {tm("onSale")}
                </h2>
                <ul className="flex flex-col">
                  {others.map((p) => (
                    <li key={p._id} className="border-b py-2">
                      <Link href={`/${shop.slug}/${p._id}`} className="group flex items-center gap-3 focus-ring">
                        <span className="flex size-16 shrink-0 items-center justify-center bg-muted">
                          {p.coverUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element -- Convex storage URL
                            <img src={p.coverUrl} alt="" loading="lazy" className="max-h-full max-w-full object-contain" />
                          ) : null}
                        </span>
                        <span className={cn(METRO_TITLE, "flex min-w-0 flex-col gap-1")}>
                          <span className="truncate text-sm font-medium group-hover:underline">{p.name}</span>
                          <span className="text-sm font-semibold">
                            <SalePrice price={p.price} sale={p.sale} currency={shop.currency} />
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </aside>
            ) : null}

            <div className="min-w-0 @7xl/shop:col-span-2">
              <ProductGallery images={product.imageUrls} name={product.name} />
            </div>

            <div className="flex flex-col gap-5 @7xl/shop:col-span-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="rounded-full bg-muted px-3 py-1 text-xs font-bold tracking-wider uppercase">{tc(product.category)}</span>
                {product.condition ? <ConditionTag label={t(`conditions.${product.condition}`)} /> : null}
                {product.soldOut ? (
                  <span className="bg-foreground px-2.5 py-1 text-xs font-semibold text-background">{t("soldOut")}</span>
                ) : product.fewLeft ? (
                  <span className="border border-foreground px-2.5 py-1 text-xs font-semibold">{t("fewLeft")}</span>
                ) : null}
              </div>
              <div className={METRO_TITLE}>
                <OrderPanel
                  slug={shop.slug}
                  whatsappNumber={shop.whatsappNumber}
                  currency={shop.currency}
                  product={product}
                  label={look.buttons.label}
                  demo={mode === "demo"}
                />
              </div>
              {product.description ? (
                <p className="border-y py-4 text-sm leading-relaxed whitespace-pre-line text-pretty text-muted-foreground">{product.description}</p>
              ) : null}
              {showInfo ? (
                <ProductSection title={t("shopInfo")}>
                  <ShopInfoDetails info={info} shopName={shop.name} />
                </ProductSection>
              ) : null}
            </div>
          </div>
        </main>
        <MetroFooter shop={shop} mode={mode} categories={categories} about={look.sections.about} />
      </ShopLookScope>
    </ShopOrderProvider>
  )
}
