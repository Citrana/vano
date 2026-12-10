"use client"

import { ArrowRightIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import Link from "next/link"
import { cn } from "cn"
import type { SectionId } from "../../../../convex/lib/looks/sections"
import { SaleCountdown } from "@/features/public/sale"
import type { SectionHeadingProps, ShopSkin } from "@/features/public/shop-skin"
import { AuraCard } from "./aura-card"

/** The original's grid: two columns on phones, then 240px tiles wrapping. */
export const AURA_GRID = "grid grid-cols-2 gap-6 @min-[40rem]/shop:flex @min-[40rem]/shop:flex-wrap @min-[80rem]/shop:gap-12"

/** The original shows 4 latest and 8 on its second shelf. */
const LIMITS: Partial<Record<SectionId, number>> = { newArrivals: 4, featured: 8, sale: 8, backInStock: 8 }

/** The original's centred section heading text. */
export function AuraHeading({ id, children }: { id?: string; children: string }) {
  return (
    <h2 id={id} className="text-2xl font-semibold text-slate-800">
      {children}
    </h2>
  )
}

/**
 * Aura's section heading: the title, "Showing X of Y products" and a green
 * "View more". Y is the whole shop for Latest and Featured (as the
 * original), the section itself for the sale and back in stock.
 */
function heading(slug: string | null) {
  return function Heading({ id, headingId, title, shown, total, all, saleEndsAt }: SectionHeadingProps) {
    const t = useTranslations("TemplateShop.aura")
    const whole = id === "sale" || id === "backInStock" || id === "category" ? total : all
    const href = id === "sale" ? "/shop?sale=1" : "/shop"
    const more = (
      <>
        {t("viewMore")}
        <ArrowRightIcon className="size-3.5" aria-hidden />
      </>
    )
    return (
      <div className="flex flex-col items-center gap-2 text-center">
        <AuraHeading id={headingId}>{title}</AuraHeading>
        <div className="flex flex-wrap items-center justify-center gap-x-5 text-sm text-slate-600">
          <p className="max-w-lg">{t("showing", { count: shown, total: whole })}</p>
          {slug === null ? (
            <span className="flex items-center gap-1 text-green-700">{more}</span>
          ) : (
            <Link href={`/${slug}${href}`} className="flex min-h-11 items-center gap-1 text-green-700 hover:underline focus-ring">
              {more}
              <span className="sr-only">: {title}</span>
            </Link>
          )}
        </div>
        {saleEndsAt !== null ? <SaleCountdown endsAt={saleEndsAt} /> : null}
      </div>
    )
  }
}

/**
 * How Aura draws the shared shop blocks. `slug` is where "View more" goes
 * (null = inert, in previews); `titles` are Aura's section names.
 */
export function auraSkin(slug: string | null, titles: Partial<Record<SectionId, string>>): ShopSkin {
  return {
    Card: AuraCard,
    Heading: heading(slug),
    listClasses: () => ({ list: AURA_GRID, size: "default" }),
    heading: "text-2xl font-semibold text-slate-800",
    rowSections: [],
    filters: "bar",
    filtersAt: "top",
    stack: cn("flex flex-col"),
    section: () => "mx-auto flex w-full max-w-6xl scroll-mt-4 flex-col gap-12 py-10 @min-[40rem]/shop:py-14",
    title: (id) => titles[id] ?? null,
    limit: (id) => LIMITS[id],
  }
}
