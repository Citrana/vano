"use client"

import { MoveLeftIcon, MoveRightIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useRef, type ReactNode } from "react"
import { cn } from "cn"

const behavior = (): ScrollBehavior => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth")

/** The original's round arrows: 56px, white on 40% black, solid black on hover, at 35% of the row's height. */
const ARROW =
  "absolute top-[35%] z-10 flex size-14 cursor-pointer items-center justify-center rounded-full bg-black/40 text-white duration-300 hover:bg-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"

/**
 * Metro's carousel (the original's New Arrivals slider): 1 card per view up
 * to 480px, 2 up to 769px (moving 2 at a time), 3 up to 1025px, then 4,
 * each card with 8px on both sides; the arrows wrap around like the
 * original's infinite slider. Native scroll-snap, so it swipes on phones;
 * smooth only when motion is allowed. Widths follow `@container/shop`.
 */
export function MetroRow({ items }: { items: { id: string; card: ReactNode }[] }) {
  const t = useTranslations("TemplateShop")
  const track = useRef<HTMLUListElement>(null)

  const go = (direction: 1 | -1) => {
    const el = track.current
    if (!el) return
    const width = (el.firstElementChild as HTMLElement | null)?.offsetWidth ?? el.clientWidth
    // The original moves 2 cards at a time when 2 show, else 1.
    const perView = Math.round(el.clientWidth / Math.max(1, width))
    const step = width * (perView === 2 ? 2 : 1)
    const max = el.scrollWidth - el.clientWidth
    const atEnd = el.scrollLeft >= max - 4
    const atStart = el.scrollLeft <= 4
    const left = direction === 1 ? (atEnd ? 0 : el.scrollLeft + step) : atStart ? max : el.scrollLeft - step
    el.scrollTo({ left, behavior: behavior() })
  }

  return (
    <div className="relative">
      <ul ref={track} className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto">
        {items.map(({ id, card }) => (
          <li
            key={id}
            className="w-full shrink-0 snap-start px-2 @metro-row2/shop:w-1/2 @metro-row3/shop:w-1/3 @metro-row4/shop:w-1/4"
          >
            {card}
          </li>
        ))}
      </ul>
      {items.length > 1 ? (
        <>
          <button type="button" onClick={() => go(-1)} aria-label={t("rowPrevious")} className={cn(ARROW, "left-2")}>
            <MoveLeftIcon className="size-4" aria-hidden />
          </button>
          <button type="button" onClick={() => go(1)} aria-label={t("rowNext")} className={cn(ARROW, "right-2")}>
            <MoveRightIcon className="size-5" aria-hidden />
          </button>
        </>
      ) : null}
    </div>
  )
}
