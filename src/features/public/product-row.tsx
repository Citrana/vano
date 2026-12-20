"use client"

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { cn } from "cn"

/** Smooth scrolling only when the visitor allows motion. */
function scrollBehavior(): ScrollBehavior {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"
}

/**
 * Product cards in one sideways row (CLAUDE.md "Shop templates": a
 * template may draw a section as a carousel, `ShopSkin.rowSections`).
 * Native scroll-snap (swipe on phones), round arrows on wider screens,
 * keyboard reachable; card widths follow the page's `@container/shop`
 * (about 2 cards on phones, 3 on tablets, 4 on computers).
 */
export function ProductRow({ items }: { items: { id: string; card: ReactNode }[] }) {
  const t = useTranslations("TemplateShop")
  const track = useRef<HTMLUListElement>(null)
  const [edges, setEdges] = useState({ start: true, end: true })

  const measure = useCallback(() => {
    const el = track.current
    if (!el) return
    const start = Math.abs(el.scrollLeft) < 4
    const end = Math.abs(el.scrollLeft) + el.clientWidth >= el.scrollWidth - 4
    setEdges((current) => (current.start === start && current.end === end ? current : { start, end }))
  }, [])

  useEffect(() => {
    measure()
    const el = track.current
    if (!el) return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [measure, items.length])

  const go = (direction: 1 | -1) => {
    const el = track.current
    if (!el) return
    el.scrollBy({ left: direction * el.clientWidth * 0.9, behavior: scrollBehavior() })
  }

  const arrow =
    "absolute top-[38%] z-10 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full border bg-background text-foreground transition-colors hover:bg-foreground hover:text-background focus-ring disabled:pointer-events-none disabled:opacity-0 @3xl/shop:flex"

  return (
    <div className="relative">
      <ul
        ref={track}
        onScroll={measure}
        className="no-scrollbar -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 @3xl/shop:mx-0 @3xl/shop:scroll-px-0 @3xl/shop:gap-5 @3xl/shop:px-0"
      >
        {items.map(({ id, card }) => (
          <li key={id} className="w-[46%] shrink-0 snap-start @xl/shop:w-[31%] @5xl/shop:w-[calc(25%-0.95rem)]">
            {card}
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => go(-1)} disabled={edges.start} aria-label={t("rowPrevious")} className={cn(arrow, "-left-3")}>
        <ChevronLeftIcon className="size-5" />
      </button>
      <button type="button" onClick={() => go(1)} disabled={edges.end} aria-label={t("rowNext")} className={cn(arrow, "-right-3")}>
        <ChevronRightIcon className="size-5" />
      </button>
    </div>
  )
}
