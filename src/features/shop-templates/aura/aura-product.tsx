"use client"

import { ArrowRightIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import Link from "next/link"
import { useState } from "react"
import { cn } from "cn"
import { ConditionTag } from "@/features/public/condition-tag"
import { OrderPanel } from "@/features/public/order-panel"
import { ProductGallery } from "@/features/public/product-gallery"
import { hasShopInfo, ShopInfoDetails } from "@/features/public/shop-info"
import type { TemplateProductProps } from "../product-types"
import { AuraFrame } from "./aura-page"

type Tab = "description" | "shopInfo"

/**
 * Aura's product page (the original's, CLAUDE.md "Shop templates"):
 * "Home / Products / category", the thumbnails in a column beside the photo
 * on a soft grey tile, the name, price, choices and Order on WhatsApp
 * (`OrderPanel`, a fixed bar on phones), then tabs and "Product by {shop}".
 * Ratings, reviews, quantity, cart and the delivery / payment lines of the
 * original are left out (no such data).
 */
export function AuraProduct({ shop, look, product, categories, products, filtersSearch, mode }: TemplateProductProps) {
  const t = useTranslations("TemplateShop.aura")
  const tp = useTranslations("Public")
  const tc = useTranslations("Categories")
  const info = { openingHours: shop.openingHours ?? null, deliveryAreas: shop.deliveryAreas ?? null, socials: shop.socials ?? {} }
  const tabs: Tab[] = [...(product.description ? (["description"] as const) : []), ...(look.sections.about && hasShopInfo(info) ? (["shopInfo"] as const) : [])]
  const [tab, setTab] = useState<Tab | null>(null)
  const current = tab ?? tabs[0]
  const crumb = "hover:text-slate-900 hover:underline focus-ring"

  return (
    <AuraFrame
      shop={{ ...shop, categories: shop.categories ?? categories }}
      look={look}
      currency={shop.currency}
      products={products}
      mode={mode}
      search={filtersSearch}
      // Phones: room at the bottom for the fixed order bar (OrderPanel).
      className="pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:pb-16"
    >
      <nav aria-label={t("breadcrumb")} className="mt-8 mb-5 text-sm text-slate-600">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link href={`/${shop.slug}`} className={crumb}>
              {t("nav.home")}
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li>
            <Link href={`/${shop.slug}/shop`} className={crumb}>
              {t("products")}
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li>
            <Link href={`/${shop.slug}/shop?cat=${product.category}`} className={crumb}>
              {tc(product.category)}
            </Link>
          </li>
        </ol>
      </nav>

      <div className="flex flex-col gap-8 @min-[64rem]/shop:flex-row @min-[64rem]/shop:gap-12">
        <div className="w-full @min-[64rem]/shop:w-[35.25rem] @min-[64rem]/shop:shrink-0">
          <ProductGallery images={product.imageUrls} name={product.name} side tileClassName="aspect-square rounded-lg bg-slate-100" />
        </div>
        {/* The original's price is dark slate, not the accent. */}
        <div className="flex min-w-0 flex-1 flex-col gap-5 [--shop-price:var(--color-slate-800)]">
          <h1 className="text-3xl font-semibold text-slate-800">{product.name}</h1>
          {product.condition || product.soldOut || product.fewLeft ? (
            <div className="flex flex-wrap items-center gap-2">
              {product.condition ? <ConditionTag label={tp(`conditions.${product.condition}`)} /> : null}
              {product.soldOut ? (
                <span className="rounded-full bg-slate-700 px-2.5 py-1 text-xs font-semibold text-white">{tp("soldOut")}</span>
              ) : product.fewLeft ? (
                <span className="rounded-full border border-slate-300 px-2.5 py-1 text-xs font-semibold">{tp("fewLeft")}</span>
              ) : null}
            </div>
          ) : null}
          <OrderPanel
            slug={shop.slug}
            whatsappNumber={shop.whatsappNumber}
            currency={shop.currency}
            product={product}
            label={look.buttons.label}
            demo={mode === "demo"}
          />
        </div>
      </div>

      <div className="my-16 text-sm text-slate-600">
        {tabs.length > 0 ? (
          <div className="max-w-2xl">
            <div role="tablist" className="mb-6 flex border-b border-slate-200">
              {tabs.map((key) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  id={`aura-tab-${key}`}
                  aria-selected={key === current}
                  aria-controls="aura-tabpanel"
                  onClick={() => setTab(key)}
                  className={cn("min-h-11 px-3 font-medium focus-ring", key === current ? "border-b-[1.5px] border-slate-700 font-semibold text-slate-700" : "text-slate-500")}
                >
                  {t(key)}
                </button>
              ))}
            </div>
            <div id="aura-tabpanel" role="tabpanel" aria-labelledby={`aura-tab-${current}`}>
              {current === "description" ? <p className="max-w-xl whitespace-pre-line text-pretty">{product.description}</p> : <ShopInfoDetails info={info} shopName={shop.name} />}
            </div>
          </div>
        ) : null}

        <div className="mt-14 flex items-center gap-3">
          {shop.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- Convex storage URL
            <img src={shop.logoUrl} alt="" className="size-11 rounded-full object-contain ring-1 ring-slate-400" />
          ) : (
            <span aria-hidden className="flex size-11 items-center justify-center rounded-full bg-slate-100 text-lg font-semibold text-slate-700 ring-1 ring-slate-400">
              {shop.name.charAt(0).toUpperCase()}
            </span>
          )}
          <div>
            <p className="font-medium text-slate-600">{t("productBy", { shop: shop.name })}</p>
            <Link href={`/${shop.slug}/shop`} className="flex min-h-8 items-center gap-1.5 text-green-700 hover:underline focus-ring">
              {t("viewStore")}
              <ArrowRightIcon className="size-3.5" aria-hidden />
            </Link>
          </div>
        </div>
      </div>
    </AuraFrame>
  )
}
