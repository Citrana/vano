"use client"

import { useTranslations } from "next-intl"
import Link from "next/link"
import type { ReactNode } from "react"
import { cn } from "cn"
import type { Highlight } from "../../../../convex/lib/looks/highlights"
import type { TemplateMode, SpotlightProduct } from "../types"
import { HIGHLIGHT_ICON } from "../highlight-icons"
import { METRO_TITLE } from "./fonts"
import type { PromoTile } from "./metro-rules"

/** The original's "Shop Now" button: ink, 185×50, text-lg bold (DM Sans), black on hover. */
const SHOP_NOW = "flex h-[50px] w-[185px] items-center justify-center bg-primary text-lg font-bold text-primary-foreground duration-300 group-hover:bg-black"

/** A link inside the shop: inert in previews. */
function ShopLink({ href, mode, label, className, children }: { href: string; mode: TemplateMode; label?: string; className?: string; children: ReactNode }) {
  if (mode === "preview") return <div className={className}>{children}</div>
  return (
    <Link href={href} aria-label={label} className={cn(className, "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring")}>
      {children}
    </Link>
  )
}

/**
 * The seller's highlights as the original's strip under the slider: white,
 * a bottom border, the items spread across the 1440px column
 * (`justify-between`), each 288px wide with its icon and one line (the
 * title; the optional line is read out, not shown), a small shadow that
 * grows on hover (a recorded Metro exception). Hidden when empty.
 */
export function MetroStrip({ highlights }: { highlights: readonly Highlight[] }) {
  const t = useTranslations("TemplateShop.metro")
  if (highlights.length === 0) return null
  return (
    <section aria-label={t("highlightsLabel")} className="w-full border-b border-b-gray-200 bg-white px-4 py-4">
      <ul className="mx-auto flex min-h-20 max-w-[1440px] flex-col items-center justify-between @metro-md/shop:h-20 @metro-md/shop:flex-row">
        {highlights.map((item, i) => {
          const Icon = HIGHLIGHT_ICON[item.icon]
          return (
            // As the original: the first item keeps its 288px, the others size to their text from 667px.
            <li key={i} title={item.text} className={cn("flex w-72 items-center gap-2 shadow-sm duration-300 hover:shadow-md", i > 0 && "@metro-md/shop:w-auto")}>
              <span aria-hidden className="w-6 text-center text-xl">
                <Icon className="inline size-5" />
              </span>
              <p className="text-base text-metro-light">
                {item.title}
                {item.text ? <span className="sr-only">: {item.text}</span> : null}
              </p>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/**
 * The original's promo mosaic (`py-20`: its top 80px is the page column's `pt-20`): one 780×780 tile on the left, two
 * 784×370 tiles stacked on the right (gap 16px, 40px from 960px), side by
 * side from 667px. Tiles come from real Offers first, then categories
 * (`promoTiles`); with 2 tiles only the stacked column shows, with 1 a
 * single wide tile. Hidden when empty.
 */
export function MetroPromoTiles({ tiles, mode }: { tiles: readonly PromoTile[]; mode: TemplateMode }) {
  const t = useTranslations("TemplateShop.metro")
  if (tiles.length === 0) return null
  const [first, ...rest] = tiles
  if (tiles.length < 3) {
    return (
      <section aria-label={t("promoLabel")} className="flex w-full flex-col gap-4 pb-20 @metro-lg/shop:gap-10">
        {tiles.map((tile) => (
          <PromoTileView key={tile.key} tile={tile} shape="wide" mode={mode} />
        ))}
      </section>
    )
  }
  return (
    <section
      aria-label={t("promoLabel")}
      className="flex w-full flex-col items-center justify-between gap-4 pb-20 @metro-md/shop:flex-row @metro-lg/shop:gap-10"
    >
      <div className="h-full w-full @metro-md/shop:w-2/3 @metro-lg/shop:w-1/2">
        <PromoTileView tile={first} shape="square" mode={mode} />
      </div>
      <div className="flex h-auto w-full flex-col gap-4 @metro-md/shop:w-2/3 @metro-lg/shop:w-1/2 @metro-lg/shop:gap-10">
        {rest.map((tile) => (
          <PromoTileView key={tile.key} tile={tile} shape="wide" mode={mode} />
        ))}
      </div>
    </section>
  )
}

/**
 * One tile, drawn like the original artwork, sizes in % of the tile's
 * width with readable minimums:
 * - square (780×780): the photo across the top 56%, the text block from
 *   60% down at 8% from the left;
 * - wide (784×370): text on the left at 6.6%, the photo filling the right 45%.
 * "Up to X%" only on real offers.
 */
function PromoTileView({ tile, shape, mode }: { tile: PromoTile; shape: "square" | "wide"; mode: TemplateMode }) {
  const t = useTranslations("TemplateShop.metro")
  const tc = useTranslations("Categories")
  const title = tile.kind === "offer" ? tile.name || t("specialOffer") : tc(tile.category)
  const square = shape === "square"
  return (
    <ShopLink
      href={tile.href}
      mode={mode}
      label={title}
      className={cn("group @container relative block w-full overflow-hidden bg-metro-soft-2", square ? "aspect-square" : "aspect-[784/370] min-h-[200px]")}
    >
      {tile.coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- Convex storage URL
        <img
          src={tile.coverUrl}
          alt=""
          loading="lazy"
          className={cn("absolute object-cover", square ? "inset-x-0 top-0 h-[56%] w-full" : "inset-y-0 right-0 h-full w-[45%]")}
        />
      ) : null}
      <div
        className={cn(
          "absolute flex flex-col items-start text-primary",
          square ? "top-[60%] left-[8.2%] w-[84%]" : "top-1/2 left-[6.6%] w-[46%] -translate-y-1/2",
        )}
      >
        <h3 className="text-[max(18px,4.6cqw)] leading-tight font-medium">{title}</h3>
        {tile.kind === "offer" ? (
          <p className="mt-[max(6px,3.5cqw)] flex items-baseline gap-x-[1.2cqw] text-[max(12px,2cqw)] text-metro-light">
            {t("upTo")}
            <span className="text-[max(20px,5.1cqw)] leading-none font-medium text-primary">{t("percent", { percent: tile.percent })}</span>
            {t("off")}
          </p>
        ) : null}
        <span
          aria-hidden
          className={cn(
            METRO_TITLE,
            "mt-[max(10px,5cqw)] flex h-[max(44px,6.4cqw)] w-[max(120px,23.7cqw)] items-center justify-center bg-primary text-[max(13px,1.8cqw)] font-semibold text-primary-foreground duration-300 group-hover:bg-black",
          )}
        >
          {t("shopNow")}
        </span>
      </div>
    </ShopLink>
  )
}

/**
 * The original's "Product of the year" band, as the seller's Spotlight:
 * h-80 with a bottom margin of 80px, #F3F3F3 on phones; from 667px the
 * band (the product photo filling its left part) with the text block on
 * the right half (2/3 up to 1280px): the title (text-3xl semibold), the
 * product's own description, and Shop Now opening the product. Hidden
 * when no product is picked or visitors can't see it.
 */
export function MetroSpotlight({
  slug,
  title,
  product,
  mode,
}: {
  slug: string
  title: string | null
  product: SpotlightProduct | null | undefined
  mode: TemplateMode
}) {
  const t = useTranslations("TemplateShop.metro")
  if (!product) return null
  const heading = title ?? t("spotlight")
  return (
    <ShopLink href={`/${slug}/${product._id}`} mode={mode} label={`${heading}: ${product.name}`} className="group mb-20 block w-full">
      <section className={cn(METRO_TITLE, "relative h-80 w-full bg-metro-soft-2")}>
        {product.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- Convex storage URL
          <img src={product.coverUrl} alt="" loading="lazy" className="absolute inset-y-0 left-[6%] hidden h-full w-[28%] object-cover @metro-md/shop:block" />
        ) : null}
        <div className="absolute top-0 right-0 flex h-80 w-full flex-col items-start justify-center gap-6 px-4 @metro-md/shop:w-2/3 @metro-md/shop:px-0 @metro-xl/shop:w-1/2">
          <h2 className="text-3xl font-semibold text-primary">{heading}</h2>
          {product.description ? (
            <p className="mr-4 line-clamp-3 max-w-[600px] text-base font-normal text-primary">{product.description}</p>
          ) : (
            <p className="mr-4 max-w-[600px] text-base font-normal text-primary">{product.name}</p>
          )}
          <span aria-hidden className={cn(SHOP_NOW, "font-[family-name:var(--font-metro-body)]")}>
            {t("shopNow")}
          </span>
        </div>
      </section>
    </ShopLink>
  )
}
