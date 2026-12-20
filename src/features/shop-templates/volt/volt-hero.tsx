"use client"

import { ArrowLeftIcon, ArrowRightIcon, PauseIcon, PlayIcon } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import Link from "next/link"
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react"
import { cn } from "cn"
import type { ResolvedBanner, ResolvedSlide } from "../../../../convex/lib/looks/resolve"
import { slideHref } from "../../../../convex/lib/looks/slides"
import { formatMoney, type Currency } from "../../../../convex/lib/money"
import { EventBanner } from "@/features/shop-looks/events/event-banner"
import { ShopBanner } from "@/features/shop-looks/shop-banner"
import type { HeroItem } from "../page-rules"
import type { TemplateMode } from "../types"
import { VOLT_HEAD } from "./fonts"
import { VoltLink } from "./volt-chrome"
import { liveTarget, saving, type SideCard } from "./volt-rules"

const AUTOPLAY_MS = 5000

function subscribeMotion(onChange: () => void) {
  const query = window.matchMedia("(prefers-reduced-motion: reduce)")
  query.addEventListener("change", onChange)
  return () => query.removeEventListener("change", onChange)
}
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

export type VoltHeroItem = HeroItem<ResolvedSlide<string>, ResolvedBanner<string>>

const itemKey = (item: VoltHeroItem) => (item.kind === "slide" ? item.slide.image : item.kind)

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
const ARROW = cn("flex size-[50px] cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground duration-300 hover:bg-volt-hot hover:text-volt-hot-foreground", FOCUS)

/**
 * Volt's hero, the original's: the slider (the live event banner, the
 * seller's slides, the shop's own banner: `heroItems`) beside a product
 * card, on a light ground. A seller's slide is their photo on the left and,
 * on the right, the small spaced tag, the large title, the line and the pill
 * button. Round accent arrows sit at the bottom right. It autoplays only
 * when motion is allowed, pauses on hover / focus and has a pause button.
 * Without a product card the slider takes the whole width.
 */
export function VoltHero({
  items,
  card,
  slug,
  base,
  currency,
  saleRunning,
  bannerLinksToSale,
  mode,
}: {
  items: VoltHeroItem[]
  /** The card beside the slider (`sideCard`); null = none. */
  card: SideCard | null
  slug: string
  /** Where the slides' buttons and the sale link go (`catalogPath`). */
  base: string
  currency: Currency
  saleRunning: boolean
  bannerLinksToSale: boolean
  mode: TemplateMode
}) {
  const preview = mode === "preview"
  return (
    <div className="flex w-full flex-col bg-volt-soft @volt-lg/shop:flex-row @volt-lg/shop:justify-end">
      <div className={cn("min-w-0 flex-1", card && "@volt-lg/shop:w-7/12 @volt-lg/shop:flex-none @volt-xl/shop:w-9/12")}>
        <Slider items={items} base={base} saleRunning={saleRunning} bannerLinksToSale={bannerLinksToSale} preview={preview} />
      </div>
      {card ? (
        <div className="@volt-lg/shop:w-5/12 @volt-xl/shop:w-3/12">
          <SideProduct card={card} slug={slug} currency={currency} mode={mode} />
        </div>
      ) : null}
    </div>
  )
}

function Slider({ items, base, saleRunning, bannerLinksToSale, preview }: { items: VoltHeroItem[]; base: string; saleRunning: boolean; bannerLinksToSale: boolean; preview: boolean }) {
  const t = useTranslations("TemplateShop.volt")
  const track = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [hovered, setHovered] = useState(false)
  const reduced = useSyncExternalStore(subscribeMotion, reducedMotion, () => true)
  const several = items.length > 1

  const go = useCallback(
    (to: number) => {
      const el = track.current
      if (!el) return
      const next = (to + items.length) % items.length
      el.scrollTo({ left: next * el.clientWidth, behavior: reducedMotion() ? "auto" : "smooth" })
    },
    [items.length],
  )

  const playing = several && !preview && !reduced && !paused && !hovered
  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => go(index + 1), AUTOPLAY_MS)
    return () => window.clearTimeout(timer)
  }, [playing, index, go])

  // No items at all: a plain accent band, as every template without hero content.
  if (items.length === 0) return <div aria-hidden className="h-40 w-full bg-primary @volt-lg/shop:h-72" />

  return (
    <section
      aria-roledescription={several ? "carousel" : undefined}
      aria-label={t("heroLabel")}
      className="relative w-full"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
    >
      <div ref={track} onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))} className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto">
        {items.map((item, i) => (
          <div
            key={itemKey(item)}
            role={several ? "group" : undefined}
            aria-roledescription={several ? "slide" : undefined}
            aria-label={several ? t("slideOf", { index: i + 1, total: items.length }) : undefined}
            inert={several && i !== index ? true : undefined}
            className="w-full shrink-0 snap-center"
          >
            {item.kind === "slide" ? (
              <Slide slide={item.slide} base={base} saleRunning={saleRunning} preview={preview} priority={i === 0} active={i === index} />
            ) : (
              <BannerSlide item={item} base={base} linksToSale={bannerLinksToSale} preview={preview} priority={i === 0} />
            )}
          </div>
        ))}
      </div>

      {several ? (
        <div className="absolute right-4 bottom-4 flex items-center gap-3 @volt-xl/shop:right-[60px] @volt-xl/shop:bottom-[4%]">
          {!reduced && !preview ? (
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? t("play") : t("pause")}
              className={cn("flex size-9 cursor-pointer items-center justify-center rounded-full bg-black/45 text-white", FOCUS)}
            >
              {paused ? <PlayIcon className="size-3.5" /> : <PauseIcon className="size-3.5" />}
            </button>
          ) : null}
          <button type="button" onClick={() => go(index - 1)} aria-label={t("previousSlide")} tabIndex={preview ? -1 : undefined} className={ARROW}>
            <ArrowLeftIcon className="size-5" aria-hidden />
          </button>
          <button type="button" onClick={() => go(index + 1)} aria-label={t("nextSlide")} tabIndex={preview ? -1 : undefined} className={ARROW}>
            <ArrowRightIcon className="size-5" aria-hidden />
          </button>
        </div>
      ) : null}
    </section>
  )
}

/** The event banner or the shop's banner as a slide, filling the frame. */
function BannerSlide({ item, base, linksToSale, preview, priority }: { item: Extract<VoltHeroItem, { kind: "event" | "banner" }>; base: string; linksToSale: boolean; preview: boolean; priority: boolean }) {
  const tp = useTranslations("Public")
  const { banner } = item
  const body = (
    <div className="relative h-[22rem] w-full overflow-hidden @volt-xl/shop:h-[32rem]">
      <div className="absolute inset-0">{banner.kind === "event" ? <EventBanner banner={banner} format="wide" /> : <ShopBanner banner={banner} priority={priority} className="h-full! w-full" />}</div>
    </div>
  )
  if (item.kind !== "event" || !linksToSale || preview) return body
  return (
    <Link href={`${base}?sale=1#products`} aria-label={tp("seeSaleItems")} className="block focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-ring">
      {body}
    </Link>
  )
}

function Slide({ slide, base, saleRunning, preview, priority, active }: { slide: ResolvedSlide<string>; base: string; saleRunning: boolean; preview: boolean; priority: boolean; active: boolean }) {
  const t = useTranslations("TemplateShop.volt")
  const target = slide.button ? liveTarget(slide.button.target, saleRunning) : null
  /** The texts come in from the right one after the other, as the original. */
  const step = (delay: string) => cn(active && "motion-safe:animate-volt-in", delay)

  let button: ReactNode = null
  if (target) {
    const className = cn("mt-2 inline-flex min-h-[58px] items-center justify-center rounded-full bg-primary px-12 text-base font-normal text-primary-foreground duration-500 hover:bg-volt-hot hover:text-volt-hot-foreground", VOLT_HEAD, FOCUS, step("[animation-delay:700ms]"))
    const label = slide.button?.label ?? t("shopNow")
    button = preview ? (
      <span className={className}>{label}</span>
    ) : (
      <Link href={slideHref(base, target)} className={className}>
        {label}
      </Link>
    )
  }

  return (
    <div className="grid items-center py-6 @volt-xl/shop:grid-cols-2 @volt-xl/shop:py-12">
      <div className="relative aspect-[5/4] w-full overflow-hidden bg-volt-line">
        {/* eslint-disable-next-line @next/next/no-img-element -- Convex storage / blob URL */}
        <img
          src={slide.image}
          alt=""
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          className="absolute inset-0 size-full object-cover"
          style={{ objectPosition: `${slide.focusX}% ${slide.focusY}%` }}
        />
      </div>
      <div className="flex flex-col items-start p-6 pb-20 text-volt-ink @volt-xl/shop:p-6 @volt-xl/shop:pb-6">
        {slide.tag ? <p className={cn("mb-4 text-base font-bold tracking-[3px] uppercase", VOLT_HEAD, step("[animation-delay:100ms]"))}>{slide.tag}</p> : null}
        {slide.title ? <h2 className={cn("mb-4 text-4xl leading-[1.2] font-bold text-balance @volt-md/shop:text-5xl @volt-xl/shop:text-[4rem]", VOLT_HEAD, step("[animation-delay:300ms]"))}>{slide.title}</h2> : null}
        {slide.subtitle ? <p className={cn("mb-4 text-base", step("[animation-delay:500ms]"))}>{slide.subtitle}</p> : null}
        {button}
      </div>
    </div>
  )
}

/**
 * The card beside the slider (the original's product with its "Save" tag):
 * the whole photo on a soft tile, then the category, the name, the prices
 * and a button that opens the product. "Save X" and "Special offer" only
 * show while the product is on sale; the seller's own title replaces
 * "Special offer".
 */
function SideProduct({ card, slug, currency, mode }: { card: SideCard; slug: string; currency: Currency; mode: TemplateMode }) {
  const t = useTranslations("TemplateShop.volt")
  const tc = useTranslations("Categories")
  const locale = useLocale()
  const href = `/${slug}/${card.id}`
  const tag = card.tag ?? (card.sale ? t("specialOffer") : null)
  return (
    <div className="relative flex h-full min-h-[26rem] flex-col bg-volt-ink text-white">
      <div className="relative flex flex-1 items-center justify-center bg-volt-line p-6">
        {/* eslint-disable-next-line @next/next/no-img-element -- Convex storage URL */}
        <img src={card.coverUrl} alt="" loading="lazy" decoding="async" className="max-h-64 w-full object-contain" />
        {card.sale || tag ? (
          <p className="absolute top-5 left-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-volt-ink">
            {card.sale ? <span className={cn("rounded bg-primary px-3 py-1.5 text-base text-primary-foreground", VOLT_HEAD)}>{t("save", { amount: formatMoney(saving(card.sale), currency, locale) })}</span> : null}
            {tag ? <span className={cn("rounded bg-white/90 px-2 py-1 text-base font-bold", VOLT_HEAD)}>{tag}</span> : null}
          </p>
        ) : null}
      </div>
      <div className="flex flex-col items-center gap-2 p-5 text-center">
        {card.category ? <span className="text-sm text-volt-mute">{tc(card.category)}</span> : null}
        <h3 className={cn("text-2xl leading-tight font-medium", VOLT_HEAD)}>{card.name}</h3>
        <p className="text-lg">
          {card.sale ? (
            <>
              <span className="sr-only">{t("was")}</span>
              <del className="me-2 text-volt-mute">{formatMoney(card.sale.original, currency, locale)}</del>
              <span className="sr-only">{t("now")}</span>
              <span className="font-bold text-white">{formatMoney(card.sale.price, currency, locale)}</span>
            </>
          ) : (
            <span className="font-bold text-white">{formatMoney(card.price, currency, locale)}</span>
          )}
        </p>
        <VoltLink
          href={href}
          mode={mode}
          className={cn("mt-1 inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-6 text-base font-normal text-primary-foreground duration-300 hover:bg-volt-hot hover:text-volt-hot-foreground", VOLT_HEAD, FOCUS)}
        >
          {t("viewProduct")}
        </VoltLink>
      </div>
    </div>
  )
}
