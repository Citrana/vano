"use client"

import { PauseIcon, PlayIcon } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import Link from "next/link"
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react"
import { cn } from "cn"
import { startingPrice } from "../../../../convex/lib/looks/heroCards"
import type { ResolvedBanner, ResolvedSlide } from "../../../../convex/lib/looks/resolve"
import { slideHref } from "../../../../convex/lib/looks/slides"
import { formatMoney, type Currency } from "../../../../convex/lib/money"
import type { GridItem } from "@/features/public/product-grid"
import { EventBanner } from "@/features/shop-looks/events/event-banner"
import { ShopBanner } from "@/features/shop-looks/shop-banner"
import type { HeroItem } from "../page-rules"
import { EMBER_COLUMN } from "./fonts"

const AUTOPLAY_MS = 5000

function subscribeMotion(onChange: () => void) {
  const query = window.matchMedia("(prefers-reduced-motion: reduce)")
  query.addEventListener("change", onChange)
  return () => query.removeEventListener("change", onChange)
}
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

export type EmberHeroItem = HeroItem<ResolvedSlide<string>, ResolvedBanner<string>>

/** The slider's frame: 640px as the original, shorter on phones. */
const FRAME = "relative h-[520px] w-full overflow-hidden @3xl/shop:h-[640px]"

const itemKey = (item: EmberHeroItem) => (item.kind === "slide" ? item.slide.image : item.kind)

/**
 * Ember's hero, the original template's full-width slider (`heroItems`:
 * the live event banner, the seller's slides, the shop's own banner). A
 * seller's slide is their photo filling the frame, a soft dark shade so the
 * white text always reads, then bottom-left: the tag, the large title, the
 * line, "Starting at" with the real lowest price of what the button opens,
 * and the accent button. The upright bar dots sit on the right. It
 * autoplays only when motion is allowed, pauses on hover / focus and has a
 * pause button.
 */
export function EmberHero({
  items,
  base,
  products,
  currency,
  saleRunning,
  bannerLinksToSale,
  preview = false,
}: {
  items: EmberHeroItem[]
  /** Where the slides' buttons and the sale link go (`catalogPath`). */
  base: string
  products: readonly GridItem[]
  currency: Currency
  saleRunning: boolean
  bannerLinksToSale: boolean
  preview?: boolean
}) {
  const t = useTranslations("TemplateShop.ember")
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

  return (
    <section
      aria-roledescription={several ? "carousel" : undefined}
      aria-label={t("heroLabel")}
      className="relative w-full bg-ember-soft"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
    >
      <div
        ref={track}
        onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}
        className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto"
      >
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
              <Slide
                slide={item.slide}
                base={base}
                products={products}
                currency={currency}
                saleRunning={saleRunning}
                preview={preview}
                priority={i === 0}
                active={i === index}
              />
            ) : (
              <BannerSlide item={item} base={base} linksToSale={bannerLinksToSale} preview={preview} priority={i === 0} />
            )}
          </div>
        ))}
      </div>

      {several ? (
        <div className="absolute top-1/2 right-2 flex -translate-y-1/2 flex-col items-center @3xl/shop:right-7">
          <ul className="flex flex-col">
            {items.map((item, i) => (
              <li key={itemKey(item)}>
                <button
                  type="button"
                  onClick={() => go(i)}
                  aria-label={t("goToSlide", { index: i + 1 })}
                  aria-current={i === index}
                  className="flex h-[38px] w-8 cursor-pointer items-center justify-center focus-visible:outline-2 focus-visible:outline-white"
                >
                  <span className={cn("h-8 w-[5px] shadow-[0_0_2px_rgba(0,0,0,0.35)] transition-colors duration-700", i === index ? "bg-primary" : "bg-[#f3f3f3]")} />
                </button>
              </li>
            ))}
          </ul>
          {!reduced && !preview ? (
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? t("play") : t("pause")}
              className="mt-1 flex size-8 items-center justify-center rounded-full bg-black/40 text-white focus-visible:outline-2 focus-visible:outline-white"
            >
              {paused ? <PlayIcon className="size-3" /> : <PauseIcon className="size-3" />}
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}

/** The event banner or the shop's banner as a slide, filling the frame. */
function BannerSlide({
  item,
  base,
  linksToSale,
  preview,
  priority,
}: {
  item: Extract<EmberHeroItem, { kind: "event" | "banner" }>
  base: string
  linksToSale: boolean
  preview: boolean
  priority: boolean
}) {
  const tp = useTranslations("Public")
  const { banner } = item
  const body = (
    <div className={FRAME}>
      <div className="absolute inset-0">
        {banner.kind === "event" ? <EventBanner banner={banner} format="wide" /> : <ShopBanner banner={banner} priority={priority} className="h-full! w-full" />}
      </div>
    </div>
  )
  if (item.kind !== "event" || !linksToSale || preview) return body
  return (
    <Link href={`${base}?sale=1#products`} aria-label={tp("seeSaleItems")} className="block focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-ring">
      {body}
    </Link>
  )
}

function Slide({
  slide,
  base,
  products,
  currency,
  saleRunning,
  preview,
  priority,
  active,
}: {
  slide: ResolvedSlide<string>
  base: string
  products: readonly GridItem[]
  currency: Currency
  saleRunning: boolean
  preview: boolean
  priority: boolean
  active: boolean
}) {
  const t = useTranslations("TemplateShop.ember")
  const locale = useLocale()
  // A sale button while no sale runs opens every product instead.
  const target = slide.button?.target.kind === "sale" && !saleRunning ? ({ kind: "all" } as const) : slide.button?.target
  const from = target ? startingPrice(products, target) : null
  /** The texts come in from the left one after the other, as the original. */
  const step = (delay: string) => cn(active && "motion-safe:animate-ember-in", delay)

  let button: ReactNode = null
  if (target) {
    const className =
      "mt-4 flex h-14 w-[170px] items-center justify-center rounded-[5px] bg-primary text-xs font-semibold tracking-wide text-primary-foreground uppercase duration-500 hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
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
    <div className={cn("bg-neutral-800", FRAME)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- Convex storage / blob URL */}
      <img
        src={slide.image}
        alt=""
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        className="absolute inset-0 size-full object-cover"
        style={{ objectPosition: `${slide.focusX}% ${slide.focusY}%` }}
      />
      {/* A soft shade behind the white header and texts: a seller's photo may be light. */}
      <div aria-hidden className="absolute inset-0 bg-linear-to-r from-black/65 via-black/35 to-black/10" />
      <div aria-hidden className="absolute inset-x-0 top-0 h-48 bg-linear-to-b from-black/60 to-transparent" />
      <div className={cn(EMBER_COLUMN, "absolute inset-x-0 bottom-14 @3xl/shop:bottom-[120px]")}>
        <div className="flex max-w-[34rem] flex-col items-start pe-10 text-white">
          {slide.tag ? <p className={cn("text-base font-bold @3xl/shop:text-xl", step("[animation-delay:200ms]"))}>{slide.tag}</p> : null}
          {slide.title ? (
            <h2 className={cn("text-3xl leading-tight font-bold text-balance @3xl/shop:text-[52px]", step("[animation-delay:400ms]"))}>{slide.title}</h2>
          ) : null}
          {slide.subtitle ? <p className={cn("mt-1 mb-1 text-sm", step("[animation-delay:600ms]"))}>{slide.subtitle}</p> : null}
          {from !== null ? (
            <p className={cn("text-sm font-semibold", step("[animation-delay:600ms]"))}>
              {t("startingAt")} <span className="ms-1 text-[22px] font-bold">{formatMoney(from, currency, locale)}</span>
            </p>
          ) : null}
          {button}
        </div>
      </div>
    </div>
  )
}
