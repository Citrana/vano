"use client"

import { ArrowLeftIcon, ArrowRightIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useRef, useState } from "react"
import { cn } from "cn"
import type { Highlight } from "../../../../convex/lib/looks/highlights"
import type { ResolvedPromoBanner } from "../../../../convex/lib/looks/resolve"
import { slideHref } from "../../../../convex/lib/looks/slides"
import type { Currency } from "../../../../convex/lib/money"
import { catalogPath } from "../../../../convex/lib/templates/registry"
import { SaleCountdown } from "@/features/public/sale"
import { ProductList, type GridItem } from "@/features/public/product-grid"
import type { SectionHeadingProps, SectionListProps } from "@/features/public/shop-skin"
import { HIGHLIGHT_ICON } from "../highlight-icons"
import type { PromoTile } from "../metro/metro-rules"
import type { TemplateMode } from "../types"
import { VOLT_COLUMN, VOLT_HEAD } from "./fonts"
import { VoltCard, VoltMiniCard, voltCardProps } from "./volt-card"
import { VoltLink } from "./volt-chrome"
import { liveTarget, pairBanners, productTabs, TABS_MAX, type TabKey } from "./volt-rules"

/** Volt's own home page blocks (CLAUDE.md "Shop templates"); each is hidden without data. */

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
const PILL = cn("inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-6 text-base font-normal text-primary-foreground duration-300 hover:bg-volt-hot hover:text-volt-hot-foreground", VOLT_HEAD)

/**
 * The seller's highlights as the original's six-item strip (an icon and a
 * short title and line, divided by thin lines); at most four here. Hidden
 * when empty.
 */
export function VoltStrip({ highlights }: { highlights: readonly Highlight[] }) {
  const t = useTranslations("TemplateShop.volt")
  if (highlights.length === 0) return null
  return (
    <section aria-label={t("highlightsLabel")} className="w-full">
      <ul className={cn("grid grid-cols-2 @volt-lg/shop:[grid-template-columns:repeat(var(--n),minmax(0,1fr))]")} style={{ "--n": highlights.length } as React.CSSProperties}>
        {highlights.map((item, i) => {
          const Icon = HIGHLIGHT_ICON[item.icon]
          return (
            <li key={i} className="flex items-center gap-4 border-r border-b border-volt-line p-6 first:border-l @volt-lg/shop:border-b-0 @volt-lg/shop:[&:nth-child(odd)]:border-l-0 @volt-lg/shop:first:border-l">
              <Icon className="size-8 shrink-0 text-(--shop-price)" aria-hidden />
              <div className="min-w-0">
                <h3 className={cn("mb-1 text-base font-medium text-volt-ink uppercase", VOLT_HEAD)}>{item.title}</h3>
                {item.text ? <p className="text-sm text-volt-grey">{item.text}</p> : null}
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/**
 * The original's two offer cards on a light ground: a small line, the name,
 * and a big "N% Off" beside a photo. They come from real Offers first, then
 * categories (`promoTiles`); a category card has no percentage. Hidden when
 * empty.
 */
export function VoltOfferCards({ tiles, mode }: { tiles: readonly PromoTile[]; mode: TemplateMode }) {
  const t = useTranslations("TemplateShop.volt")
  const tc = useTranslations("Categories")
  if (tiles.length === 0) return null
  return (
    <section aria-label={t("offersLabel")} className="w-full bg-volt-soft py-12">
      <ul className={cn(VOLT_COLUMN, "grid gap-6 @volt-lg/shop:grid-cols-2")}>
        {tiles.map((tile) => {
          const title = tile.kind === "offer" ? tile.name || t("specialOffer") : tc(tile.category)
          return (
            <li key={tile.key}>
              <VoltLink href={tile.href} mode={mode} label={title} className={cn("flex h-full items-center justify-between gap-4 rounded-[10px] border border-volt-line bg-white p-6 duration-300 hover:border-primary", FOCUS)}>
                <span className="min-w-0">
                  <span className="mb-3 block text-volt-grey">{tile.kind === "offer" ? t("nowOnSale") : t("browse")}</span>
                  <span className={cn("mb-2 block text-[1.75rem] leading-tight font-medium text-volt-ink", VOLT_HEAD)}>{title}</span>
                  {tile.kind === "offer" ? (
                    <span className={cn("block text-4xl leading-[1.2] font-bold text-volt-hot @volt-md/shop:text-[4rem]", VOLT_HEAD)}>
                      <span className="me-2 text-base font-normal text-volt-grey">{t("upTo")}</span>
                      {t("percent", { percent: tile.percent })} <span className="text-2xl font-normal text-volt-ink @volt-md/shop:text-4xl">{t("off")}</span>
                    </span>
                  ) : (
                    <span className={cn("block text-2xl font-bold text-volt-ink", VOLT_HEAD)}>{t("shopNow")}</span>
                  )}
                </span>
                {tile.coverUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- Convex storage URL
                  <img src={tile.coverUrl} alt="" loading="lazy" decoding="async" className="size-28 shrink-0 object-contain @volt-md/shop:size-40" />
                ) : null}
              </VoltLink>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** The big centred heading of the original: a small underlined line over a large title; the sale countdown when it applies. */
export function VoltHeading({ id, headingId, title, saleEndsAt }: SectionHeadingProps) {
  const t = useTranslations("TemplateShop.volt")
  const kicker = (["newArrivals", "featured", "sale", "backInStock"] as const).find((k) => k === id)
  return (
    <div className="mx-auto mb-12 flex max-w-[900px] flex-col items-center gap-3 text-center">
      {kicker ? <p className={cn("inline-block border-b-2 border-primary p-2 text-xl font-medium text-(--shop-price)", VOLT_HEAD)}>{t(`kickers.${kicker}`)}</p> : null}
      <h2 id={headingId} className={cn("text-4xl leading-[1.2] font-bold text-volt-ink @volt-md/shop:text-5xl @volt-xl/shop:text-[4rem]", VOLT_HEAD)}>
        {title}
      </h2>
      {saleEndsAt !== null ? <SaleCountdown endsAt={saleEndsAt} /> : null}
    </div>
  )
}

/** The original's "Our Products": a title, pill tabs (All, New Arrivals, Featured, On sale) and a four-column grid. */
export function VoltTabs({ products, slug, currency, mode }: { products: GridItem[]; slug: string; currency: Currency; mode: TemplateMode }) {
  const t = useTranslations("TemplateShop.volt")
  const tabs = productTabs(products)
  const [picked, setPicked] = useState<TabKey>("all")
  if (tabs.length === 0) return null
  const current = tabs.find((tab) => tab.key === picked) ?? tabs[0]
  return (
    <section aria-labelledby="volt-tabs" className={cn(VOLT_COLUMN, "py-12")}>
      <div className="mb-8 flex flex-col gap-4 @volt-lg/shop:flex-row @volt-lg/shop:items-center @volt-lg/shop:justify-between">
        <h2 id="volt-tabs" className={cn("text-[2.5rem] leading-[1.2] font-medium text-volt-ink", VOLT_HEAD)}>
          {t("ourProducts")}
        </h2>
        {tabs.length > 1 ? (
          <div role="group" aria-label={t("productTabs")} className="flex flex-wrap gap-3">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                aria-pressed={tab === current}
                onClick={() => setPicked(tab.key)}
                className={cn(
                  "min-h-11 min-w-[130px] cursor-pointer rounded-full px-5 text-base duration-300",
                  tab === current ? "bg-primary text-primary-foreground" : "bg-volt-soft text-volt-ink hover:bg-volt-line",
                  FOCUS,
                )}
              >
                {t(`tabs.${tab.key}`)}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <ul className="grid gap-6 @volt-md/shop:grid-cols-2 @volt-lg/shop:grid-cols-3 @volt-xl/shop:grid-cols-4 volt-hover:pb-32">
        {current.items.map((p) => (
          <li key={p._id} className="min-w-0">
            <VoltCard {...voltCardProps(p, slug, currency)} />
          </li>
        ))}
      </ul>
      {products.length > TABS_MAX ? (
        <div className="mt-8 flex justify-center">
          <VoltLink href={`${catalogPath("volt", slug)}#products`} mode={mode} className={cn(PILL, "min-h-12 px-10")}>
            {t("viewAll")}
          </VoltLink>
        </div>
      ) : null}
    </section>
  )
}

/**
 * The two banners side by side (the original's): the seller's photo and
 * title with a button into the shop; the right one is the running sale when
 * the seller set none ("SALE, Get up to N% off"). Hidden when empty.
 */
export function VoltBanners({ slug, banners, sale, mode }: { slug: string; banners: ResolvedPromoBanner<string>[]; sale: { percent: number } | null; mode: TemplateMode }) {
  const t = useTranslations("TemplateShop.volt")
  const tc = useTranslations("Categories")
  const items = pairBanners(banners, sale)
  if (items.length === 0) return null
  const base = catalogPath("volt", slug)
  const frame = "group relative flex aspect-[3/2] min-h-64 w-full overflow-hidden rounded-[10px] bg-primary"
  return (
    <section aria-label={t("bannersLabel")} className="py-12">
      <ul className={cn(VOLT_COLUMN, "grid gap-6", items.length > 1 && "@volt-lg/shop:grid-cols-2")}>
        {items.map((item) => {
          if (item.kind === "sale") {
            return (
              <li key="sale">
                <VoltLink href={`${base}?sale=1#products`} mode={mode} className={cn(frame, "flex-col items-center justify-center p-6 text-center text-primary-foreground", FOCUS)}>
                  <span className={cn("text-6xl leading-none font-bold @volt-md/shop:text-[4.5rem]", VOLT_HEAD)}>{t("saleWord")}</span>
                  <span className={cn("my-4 text-3xl font-bold @volt-md/shop:text-5xl", VOLT_HEAD)}>{t("getUpTo", { percent: item.percent })}</span>
                  <span aria-hidden className={cn(PILL, "bg-volt-hot text-volt-hot-foreground group-hover:bg-volt-ink")}>
                    {t("shopNow")}
                  </span>
                </VoltLink>
              </li>
            )
          }
          const { banner } = item
          const target = liveTarget(banner.target ?? { kind: "all" }, sale !== null)
          const name = banner.title ?? (target.kind === "category" ? tc(target.category) : t(`targets.${target.kind}`))
          return (
            <li key={item.slot}>
              <VoltLink href={slideHref(base, target)} mode={mode} label={name} className={cn(frame, FOCUS)}>
                {/* eslint-disable-next-line @next/next/no-img-element -- Convex storage URL */}
                <img src={banner.image} alt="" loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover duration-700 motion-safe:group-hover:scale-105" style={{ objectPosition: `${banner.focusX}% ${banner.focusY}%` }} />
                {/* A fixed shade, so the white text reads on any photo. */}
                <span aria-hidden className="absolute inset-0 bg-black/45" />
                <span className="relative flex h-full flex-col items-start justify-center gap-4 p-6 text-white @volt-md/shop:p-10">
                  <span className={cn("max-w-[80%] text-3xl leading-[1.2] font-bold text-balance @volt-md/shop:text-5xl", VOLT_HEAD)}>{name}</span>
                  <span aria-hidden className={PILL}>
                    {t("shopNow")}
                  </span>
                </span>
              </VoltLink>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

const ARROW = cn("flex h-9 w-24 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground duration-300 hover:bg-volt-hot hover:text-volt-hot-foreground", FOCUS)

/**
 * "All Product Items" in the original: a carousel of cards with the photo
 * beside the details, 3 per view on computers, 2 on tablets, 1 on phones,
 * with wide pill arrows above it. Native scroll-snap, so it swipes; smooth
 * only when motion is allowed. Room is left under each card for the actions
 * that drop out on hover.
 */
export function VoltCarousel({ products, slug, currency }: SectionListProps) {
  const t = useTranslations("TemplateShop.volt")
  const track = useRef<HTMLUListElement>(null)
  const go = (direction: 1 | -1) => {
    const el = track.current
    if (!el) return
    const step = (el.firstElementChild as HTMLElement | null)?.offsetWidth ?? el.clientWidth
    const max = el.scrollWidth - el.clientWidth
    const left = direction === 1 ? (el.scrollLeft >= max - 4 ? 0 : el.scrollLeft + step) : el.scrollLeft <= 4 ? max : el.scrollLeft - step
    el.scrollTo({ left, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })
  }
  return (
    <div className="relative">
      {products.length > 1 ? (
        <div className="mb-6 flex items-center justify-between">
          <button type="button" onClick={() => go(-1)} aria-label={t("previousProducts")} className={ARROW}>
            <ArrowLeftIcon className="size-4" aria-hidden />
          </button>
          <button type="button" onClick={() => go(1)} aria-label={t("nextProducts")} className={ARROW}>
            <ArrowRightIcon className="size-4" aria-hidden />
          </button>
        </div>
      ) : null}
      <ul ref={track} className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto">
        {products.map((p) => (
          <li key={p._id} className="w-full shrink-0 snap-start px-3 pb-6 @volt-md/shop:w-1/2 @volt-xl/shop:w-1/3 volt-hover:pb-36">
            <VoltMiniCard {...voltCardProps(p, slug, currency)} />
          </li>
        ))}
      </ul>
    </div>
  )
}

/** The second shelf ("Bestseller Products" in the original; Featured here): the same cards in a grid. */
export function VoltMiniGrid({ products, slug, currency }: SectionListProps) {
  return (
    <ul className="grid gap-6 @volt-lg/shop:grid-cols-2 @volt-xl/shop:grid-cols-3 volt-hover:pb-32">
      {products.map((p) => (
        <li key={p._id} className="min-w-0">
          <VoltMiniCard {...voltCardProps(p, slug, currency)} />
        </li>
      ))}
    </ul>
  )
}

/** The seller's category, sale and back-in-stock sections: the grid card, four across. */
export function VoltGrid({ products, slug, currency }: SectionListProps) {
  return <ProductList slug={slug} currency={currency} products={products} />
}
