"use client"

import { PauseIcon, PlayIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import Link from "next/link"
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react"
import { cn } from "cn"
import type { ResolvedBanner, ResolvedSlide } from "../../../../convex/lib/looks/resolve"
import { slideHref } from "../../../../convex/lib/looks/slides"
import { EventBanner } from "@/features/shop-looks/events/event-banner"
import { ShopBanner } from "@/features/shop-looks/shop-banner"
import { METRO_TITLE } from "./fonts"
import type { HeroItem } from "./metro-rules"

/** The original's slider timing (slick defaults: 3s per slide). */
const AUTOPLAY_MS = 3000

function subscribeMotion(onChange: () => void) {
  const query = window.matchMedia("(prefers-reduced-motion: reduce)")
  query.addEventListener("change", onChange)
  return () => query.removeEventListener("change", onChange)
}
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

export type MetroHeroItem = HeroItem<ResolvedSlide<string>, ResolvedBanner<string>>

/**
 * Metro's hero (the original template's banner slider, CLAUDE.md "Shop
 * templates"). It slides through `heroItems`: the live event banner, the
 * seller's slides and the shop's own banner, all in one frame shaped like
 * the original's 1920×597 artwork (at least 240px on phones).
 * A seller's slide is drawn like that artwork:
 * - a light grey canvas, with the text block at 15.4% from the left,
 *   centred: the title, the "Up to X%" line, then the black Shop Now
 *   button (185×50 at 1920px);
 * - the seller's photo on the right, filling its area around the focal point.
 *
 * Sizes follow the slide's width (container units) like the original
 * image, down to readable minimums on phones (44px button, decision
 * recorded in docs/shop-templates.md). The vertical 01 / 02 / 03 counter
 * sits at 7% from the left on slides (2% and smaller under 577px, and on
 * banners, with a light backing): 3px right border, the active one in
 * ink. It autoplays only when motion is allowed, pauses on hover / focus,
 * and has a pause button.
 *
 * "Up to X%" shows only when a slide's button leads to the running sale;
 * else the seller's own line. A slide opens its button's link; the event
 * banner opens the sale when it's linked to one.
 */
export function MetroHero({
  items,
  base,
  salePercent,
  bannerLinksToSale,
  preview = false,
}: {
  items: MetroHeroItem[]
  /** Where the slides' buttons and the sale link go (`catalogPath`). */
  base: string
  /** The running sale's biggest discount (null = no sale). */
  salePercent: number | null
  /** The event banner links to the sale. */
  bannerLinksToSale: boolean
  preview?: boolean
}) {
  const t = useTranslations("TemplateShop.metro")
  const track = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [hovered, setHovered] = useState(false)
  const reduced = useSyncExternalStore(subscribeMotion, reducedMotion, () => true)
  const several = items.length > 1
  // On a banner the counter needs its own backing; on a slide it sits on the light canvas, as the original.
  const onSlide = items[index]?.kind === "slide"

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
      className="relative w-full bg-white"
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
              <Slide slide={item.slide} base={base} salePercent={salePercent} preview={preview} priority={i === 0} />
            ) : (
              <BannerSlide item={item} base={base} linksToSale={bannerLinksToSale} preview={preview} priority={i === 0} />
            )}
          </div>
        ))}
      </div>

      {several ? (
        <div
          className={cn(
            "absolute top-1/2 left-[2%] flex -translate-y-1/2 flex-col items-start",
            onSlide ? "@metro-dots/shop:left-[7%]" : "rounded-sm bg-white/90 px-1.5 py-1.5",
          )}
        >
          <ul className="m-0">
            {items.map((item, i) => (
              <li key={itemKey(item)}>
                <button
                  type="button"
                  onClick={() => go(i)}
                  aria-label={t("goToSlide", { index: i + 1 })}
                  aria-current={i === index}
                  className={cn(
                    "block w-[25px] cursor-pointer border-r-[3px] text-left text-[12px] focus-visible:outline-2 focus-visible:outline-ring @metro-dots/shop:w-[30px] @metro-dots/shop:py-2 @metro-dots/shop:text-base",
                    // Inactive marks: white on a slide's grey canvas (the original), grey on the banners' white backing.
                    i === index ? "border-r-primary text-primary" : cn("text-transparent", onSlide ? "border-r-white" : "border-r-gray-300"),
                  )}
                >
                  0{i + 1}
                </button>
              </li>
            ))}
          </ul>
          {!reduced && !preview ? (
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? t("play") : t("pause")}
              className="mt-2 flex size-[25px] items-center justify-center text-primary focus-visible:outline-2 focus-visible:outline-ring @metro-dots/shop:size-[30px]"
            >
              {paused ? <PlayIcon className="size-3" /> : <PauseIcon className="size-3" />}
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}

const itemKey = (item: MetroHeroItem) => (item.kind === "slide" ? item.slide.image : item.kind)

/** The slide frame: the original artwork's shape, never under 240px. */
const FRAME = "relative aspect-[1920/597] min-h-[240px] w-full overflow-hidden"

/** The event banner or the shop's banner as a slide, filling the frame. */
function BannerSlide({
  item,
  base,
  linksToSale,
  preview,
  priority,
}: {
  item: Extract<MetroHeroItem, { kind: "event" | "banner" }>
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
        {banner.kind === "event" ? (
          // "wide" = fill the parent, with the banner's side decorations.
          <EventBanner banner={banner} format="wide" />
        ) : (
          // The shop banner has fixed heights: stretched to the frame here.
          <ShopBanner banner={banner} priority={priority} className="h-full! w-full" />
        )}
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

/** One slide, drawn like the original artwork; sizes in % of the slide's width (`cqw`), with readable minimums. */
function Slide({
  slide,
  base,
  salePercent,
  preview,
  priority,
}: {
  slide: ResolvedSlide<string>
  base: string
  salePercent: number | null
  preview: boolean
  priority: boolean
}) {
  const t = useTranslations("TemplateShop.metro")
  // A sale button while no sale runs opens every product instead.
  const target = slide.button?.target.kind === "sale" && salePercent === null ? ({ kind: "all" } as const) : slide.button?.target
  const href = target ? slideHref(base, target) : null
  const upTo = slide.button?.target.kind === "sale" && salePercent !== null

  const body: ReactNode = (
    <div className={cn("@container bg-metro-soft", FRAME)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- Convex storage / blob URL */}
      <img
        src={slide.image}
        alt=""
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        className="absolute inset-y-0 right-[8%] h-full w-[42%] object-cover"
        style={{ objectPosition: `${slide.focusX}% ${slide.focusY}%` }}
      />
      <div className="absolute top-1/2 left-[15.4%] flex w-[40%] -translate-y-1/2 flex-col items-start text-primary">
        {slide.tag ? <p className="mb-[max(6px,0.6cqw)] text-[max(11px,0.73cqw)] tracking-wide text-metro-light uppercase">{slide.tag}</p> : null}
        {slide.title ? (
          <h2 className="text-[max(20px,2.5cqw)] leading-tight font-medium text-balance">{slide.title}</h2>
        ) : null}
        {upTo || slide.subtitle ? (
          <p className="mt-[max(10px,2.3cqw)] flex flex-wrap items-baseline gap-x-[0.5cqw] text-[max(12px,0.83cqw)] text-metro-light">
            {upTo ? (
              <>
                {t("upTo")}
                <span className="text-[max(20px,2.08cqw)] leading-none font-medium text-primary">{t("percent", { percent: salePercent })}</span>
              </>
            ) : null}
            {slide.subtitle ? <span>{slide.subtitle}</span> : null}
          </p>
        ) : null}
        {href ? (
          <span
            aria-hidden
            className={cn(
              METRO_TITLE,
              "mt-[max(12px,2.8cqw)] flex h-[max(44px,2.6cqw)] w-[max(120px,9.64cqw)] items-center justify-center bg-primary text-[max(13px,0.73cqw)] font-semibold text-primary-foreground duration-300 group-hover:bg-black",
            )}
          >
            {slide.button?.label ?? t("shopNow")}
          </span>
        ) : null}
      </div>
    </div>
  )

  if (!href) return body
  if (preview) return <div className="group">{body}</div>
  return (
    <Link href={href} aria-label={slide.title ?? slide.button?.label ?? t("shopNow")} className="group block focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-ring">
      {body}
    </Link>
  )
}
