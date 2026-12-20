"use client"

import { useTranslations } from "next-intl"
import type { ReactNode } from "react"
import { cn } from "cn"
import { catalogPath } from "../../../../convex/lib/templates/registry"
import { ProductList, type GridItem } from "@/features/public/product-grid"
import { ShopSkinProvider, useShopSkin } from "@/features/public/shop-skin"
import type { Currency } from "../../../../convex/lib/money"
import type { TemplateMode } from "../types"
import { VOLT_HEAD } from "./fonts"
import { VoltLink } from "./volt-chrome"
import { VoltSideCard } from "./volt-card"

/** The blocks of the original's left column that both the Shop and the product page draw. */

/** A titled group of the column (the original's h4 over a list). */
export function SideGroup({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("mb-8", className)}>
      <h3 className={cn("mb-3 text-2xl font-medium text-volt-ink", VOLT_HEAD)}>{title}</h3>
      {children}
    </section>
  )
}

/** The original's "Featured products": thumbnails with name and price. Hidden without any. */
export function FeaturedList({ products, slug, currency, exclude }: { products: readonly GridItem[]; slug: string; currency: Currency; exclude?: string }) {
  const t = useTranslations("TemplateShop.volt")
  const skin = useShopSkin()
  const picked = products.filter((p) => p._id !== exclude && !p.soldOut)
  const shown = [...picked.filter((p) => p.featured), ...picked.filter((p) => !p.featured)].slice(0, 3)
  if (shown.length === 0) return null
  return (
    <SideGroup title={t("featuredProducts")}>
      <ShopSkinProvider skin={{ ...skin, Card: VoltSideCard, listClasses: () => ({ list: "flex flex-col gap-4", size: "default" }) }}>
        <ProductList slug={slug} currency={currency} products={shown} />
      </ShopSkinProvider>
    </SideGroup>
  )
}

/** The original's "SALE, Get up to N% off" banner of the column; only while a sale runs. */
export function SaleBanner({ slug, percent, mode }: { slug: string; percent: number | null; mode: TemplateMode }) {
  const t = useTranslations("TemplateShop.volt")
  if (percent === null) return null
  return (
    <VoltLink
      href={`${catalogPath("volt", slug)}?sale=1#products`}
      mode={mode}
      className="mb-8 flex flex-col items-center rounded-[10px] bg-primary p-6 text-center text-primary-foreground duration-300 hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <span className={cn("text-5xl leading-none font-bold", VOLT_HEAD)}>{t("saleWord")}</span>
      <span className={cn("my-3 text-2xl font-bold", VOLT_HEAD)}>{t("getUpTo", { percent })}</span>
      <span aria-hidden className={cn("inline-flex min-h-10 items-center rounded-full bg-volt-hot px-5 text-base text-volt-hot-foreground", VOLT_HEAD)}>
        {t("shopNow")}
      </span>
    </VoltLink>
  )
}
