"use client"

import { ArrowRightIcon, ChevronRightIcon } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import Link from "next/link"
import type { ReactNode } from "react"
import { cn } from "cn"
import type { Category } from "../../../../convex/lib/catalog"
import { formatMoney, type Currency } from "../../../../convex/lib/money"
import { startingPrice } from "../../../../convex/lib/looks/heroCards"
import type { ResolvedBanner, ResolvedHeroCard } from "../../../../convex/lib/looks/resolve"
import type { SlideTarget } from "../../../../convex/lib/looks/slides"
import type { GridItem } from "@/features/public/product-grid"
import { EventBanner } from "@/features/shop-looks/events/event-banner"
import { ShopBanner } from "@/features/shop-looks/shop-banner"
import type { TemplateMode } from "../types"
import { AURA_COLUMN, AURA_GUTTER } from "./aura-chrome"

/** The Shop page filtered the way a card's link asks. */
function targetHref(slug: string, target: SlideTarget, saleRunning: boolean): string {
  const base = `/${slug}/shop`
  if (target.kind === "category") return `${base}?cat=${encodeURIComponent(target.category)}`
  // A "sale" card while no sale runs opens every product.
  if (target.kind === "sale" && saleRunning) return `${base}?sale=1`
  return base
}

/** A whole card that links, inert in previews. */
function CardLink({ href, mode, label, className, children }: { href: string; mode: TemplateMode; label?: string; className: string; children: ReactNode }) {
  if (mode === "preview") return <div className={className}>{children}</div>
  return (
    <Link href={href} aria-label={label} className={cn(className, "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring")}>
      {children}
    </Link>
  )
}

const LARGE = "group relative flex flex-1 flex-col overflow-hidden rounded-3xl bg-green-200 @min-[80rem]/shop:min-h-100"
/** The two small cards' tints and title gradients, in the original's order. */
const SMALL = [
  { card: "bg-orange-200", title: "from-slate-800 to-orange-700" },
  { card: "bg-blue-200", title: "from-slate-800 to-blue-700" },
]
const GRADIENT_TEXT = "bg-gradient-to-r bg-clip-text text-transparent break-words"

/**
 * Aura's hero (the original's, CLAUDE.md "Shop templates"): one large green
 * card (news pill, gradient title, "Starts from" the real lowest price of
 * what it opens, a button, the photo in its corner) and two small tinted
 * cards. A live event banner takes the large card's place. Until the seller
 * has filled all three, the shop's own banner shows instead.
 */
export function AuraHero({
  cards,
  banner,
  products,
  slug,
  currency,
  saleRunning,
  bannerLinksToSale,
  mode,
}: {
  cards: readonly ResolvedHeroCard<string>[]
  banner: ResolvedBanner<string>
  products: readonly GridItem[]
  slug: string
  currency: Currency
  saleRunning: boolean
  bannerLinksToSale: boolean
  mode: TemplateMode
}) {
  const t = useTranslations("TemplateShop.aura")
  const tp = useTranslations("Public")
  const locale = useLocale()
  const preview = mode === "preview"

  const event =
    banner.kind === "event" ? (
      bannerLinksToSale && !preview ? (
        <Link href={`/${slug}/shop?sale=1`} aria-label={tp("seeSaleItems")} className="absolute inset-0 focus-ring">
          <EventBanner banner={banner} format="wide" />
        </Link>
      ) : (
        <div className="absolute inset-0">
          <EventBanner banner={banner} format="wide" />
        </div>
      )
    ) : null

  if (cards.length < 3) {
    if (banner.kind === "none") return null
    const still = <ShopBanner banner={banner} priority={!preview} />
    return (
      <section aria-label={t("heroLabel")} className={AURA_GUTTER}>
        <div className={cn(AURA_COLUMN, "my-6 overflow-hidden rounded-3xl @min-[40rem]/shop:my-10")}>
          {banner.kind === "event" && bannerLinksToSale && !preview ? (
            <Link href={`/${slug}/shop?sale=1`} aria-label={tp("seeSaleItems")} className="block focus-ring">
              {still}
            </Link>
          ) : (
            still
          )}
        </div>
      </section>
    )
  }

  const [large, ...small] = cards
  const price = startingPrice(products, large.target)

  return (
    <section aria-label={t("heroLabel")} className={AURA_GUTTER}>
      <div className={cn(AURA_COLUMN, "my-6 flex flex-col gap-5 @min-[40rem]/shop:my-10 @min-[80rem]/shop:flex-row @min-[80rem]/shop:gap-8")}>
        {event ? (
          <div className={cn(LARGE, "min-h-64 @min-[48rem]/shop:min-h-100")}>{event}</div>
        ) : (
          <CardLink href={targetHref(slug, large.target, saleRunning)} mode={mode} label={large.title} className={LARGE}>
            <div className="relative z-10 flex flex-col items-start p-5 @min-[40rem]/shop:p-16 @min-[40rem]/shop:max-w-[60%] @min-[64rem]/shop:max-w-[65%]">
              {large.badge ? (
                <span className="inline-flex items-center gap-3 rounded-full bg-green-300 p-1 pr-4 text-xs text-green-900 @min-[40rem]/shop:text-sm">
                  <span className="rounded-full bg-green-800 px-3 py-1 text-xs text-white">{t("news")}</span>
                  {large.badge}
                  <ChevronRightIcon className="size-4 shrink-0 motion-safe:transition-all motion-safe:group-hover:ml-2" aria-hidden />
                </span>
              ) : null}
              <h2 className={cn(GRADIENT_TEXT, "my-3 max-w-md from-slate-600 to-green-700 text-3xl leading-[1.2] font-medium @min-[40rem]/shop:text-5xl")}>{large.title}</h2>
              {price !== null ? (
                <div className="mt-4 text-sm font-medium text-slate-800 @min-[40rem]/shop:mt-8">
                  <p>{t("startsFrom")}</p>
                  <p className="text-3xl">{formatMoney(price, currency, locale)}</p>
                </div>
              ) : null}
              <span className="mt-4 rounded-md bg-slate-800 px-7 py-2.5 text-sm text-white transition motion-safe:group-hover:scale-103 group-hover:bg-slate-900 @min-[40rem]/shop:mt-10 @min-[40rem]/shop:px-12 @min-[40rem]/shop:py-5">
                {large.buttonLabel ?? t("learnMore")}
              </span>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element -- Convex storage / blob URL */}
            <img
              src={large.image}
              alt=""
              loading={preview ? "lazy" : "eager"}
              className="max-h-96 w-full self-end rounded-t-2xl object-contain object-bottom @min-[40rem]/shop:absolute @min-[40rem]/shop:right-0 @min-[40rem]/shop:bottom-0 @min-[40rem]/shop:max-h-[92%] @min-[40rem]/shop:w-auto @min-[40rem]/shop:max-w-[40%] @min-[48rem]/shop:right-10 @min-[64rem]/shop:max-w-sm"
            />
          </CardLink>
        )}
        <div className="flex w-full flex-col gap-5 text-sm text-slate-600 @min-[48rem]/shop:flex-row @min-[80rem]/shop:max-w-sm @min-[80rem]/shop:flex-col">
          {small.map((card, i) => (
            <CardLink
              key={card.slot}
              href={targetHref(slug, card.target, saleRunning)}
              mode={mode}
              label={card.title}
              className={cn("group flex w-full flex-1 items-center justify-between gap-4 rounded-3xl p-6 px-8", SMALL[i].card)}
            >
              <div className="min-w-0">
                <p className={cn(GRADIENT_TEXT, "max-w-40 text-3xl font-medium", SMALL[i].title)}>{card.title}</p>
                <p className="mt-4 flex items-center gap-1">
                  {t("viewMore")}
                  <ArrowRightIcon className="size-[18px] motion-safe:transition-all motion-safe:group-hover:ml-2" aria-hidden />
                </p>
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element -- Convex storage / blob URL */}
              <img src={card.image} alt="" loading="lazy" className="max-h-40 w-35 shrink-0 rounded-xl object-contain" />
            </CardLink>
          ))}
        </div>
      </div>
    </section>
  )
}

/** At least this many chips per half of the ribbon, so it never shows a gap. */
const HALF = 12

/**
 * Aura's category ribbon: the shop's categories scrolling sideways, fading
 * at both ends, pausing on hover and keyboard focus. With reduced motion it
 * is a plain wrapped row. Hidden with fewer than two categories.
 */
export function AuraMarquee({ categories, slug, mode }: { categories: readonly Category[]; slug: string; mode: TemplateMode }) {
  const t = useTranslations("TemplateShop.aura")
  const tc = useTranslations("Categories")
  if (categories.length < 2) return null
  const half = Array.from({ length: Math.ceil(HALF / categories.length) }, () => categories).flat()
  const preview = mode === "preview"
  const CHIP = "mr-4 inline-block shrink-0 rounded-lg bg-slate-100 px-5 py-2 text-xs whitespace-nowrap text-slate-500 transition-colors duration-300 @min-[40rem]/shop:text-sm"

  const chips = (copy: number) =>
    half.map((category, i) => {
      // One real set for keyboard and screen readers; the repeats only fill the ribbon.
      const repeat = copy > 0 || i >= categories.length
      return (
        <li key={`${copy}-${i}`} aria-hidden={repeat || undefined} className={cn(repeat && "motion-reduce:hidden")}>
          {preview ? (
            <span className={CHIP}>{tc(category)}</span>
          ) : (
            <Link href={`/${slug}/shop?cat=${category}`} tabIndex={repeat ? -1 : undefined} className={cn(CHIP, "hover:bg-slate-600 hover:text-white focus-ring")}>
              {tc(category)}
            </Link>
          )}
        </li>
      )
    })

  return (
    <nav aria-label={t("categoriesLabel")} className={AURA_GUTTER}>
      <div className={cn(AURA_COLUMN, "group relative overflow-hidden select-none @min-[40rem]/shop:my-10")}>
        <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 z-10 w-20 bg-gradient-to-r from-white to-transparent motion-reduce:hidden" />
        <ul className="flex w-max py-1 group-focus-within:[animation-play-state:paused] group-hover:[animation-play-state:paused] motion-safe:animate-aura-marquee motion-safe:@min-[40rem]/shop:animate-aura-marquee-slow motion-reduce:w-full motion-reduce:flex-wrap motion-reduce:justify-center motion-reduce:gap-y-3">
          {chips(0)}
          {chips(1)}
        </ul>
        <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 z-10 w-20 bg-gradient-to-l from-white to-transparent motion-reduce:hidden @min-[48rem]/shop:w-40" />
      </div>
    </nav>
  )
}
