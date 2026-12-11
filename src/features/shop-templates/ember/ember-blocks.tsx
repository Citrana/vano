"use client"

import { useTranslations } from "next-intl"
import { useState } from "react"
import { cn } from "cn"
import type { Category } from "../../../../convex/lib/catalog"
import type { ResolvedPromoBanner } from "../../../../convex/lib/looks/resolve"
import { slideHref, type SlideTarget } from "../../../../convex/lib/looks/slides"
import type { Currency } from "../../../../convex/lib/money"
import { catalogPath } from "../../../../convex/lib/templates/registry"
import { ProductList, type GridItem } from "@/features/public/product-grid"
import { ShopSkinProvider, useShopSkin, type SectionListProps, type ShopSkin } from "@/features/public/shop-skin"
import type { TemplateMode } from "../types"
import { emberCardProps, EmberRowCard, EmberShelfCard, EmberShortCard } from "./ember-card"
import { EmberLink } from "./ember-chrome"
import { columnProducts, EMBER_FEATURED_STEP, emberCards, emberTiles, liveTarget } from "./ember-rules"

/** Ember's own home page blocks (CLAUDE.md "Shop templates"); each is hidden without data. */

const BLOCK = "pb-[60px]"

/** The original's white button on a picture, accent on hover. */
const PICTURE_BUTTON =
  "relative flex min-h-11 max-w-[85%] items-center justify-center bg-white px-6 text-center text-[13px] font-semibold text-ember-ink shadow-[0_0_8px_rgba(0,0,0,0.12)] duration-300 group-hover:bg-primary group-hover:text-primary-foreground"

const PICTURE_LINK = "group relative flex size-full items-center justify-center overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"

const ZOOM = "absolute inset-0 size-full object-cover duration-700 motion-safe:group-hover:scale-105"

/** What a card opens, in words (its title when the seller gave none). */
function useTargetName() {
  const t = useTranslations("TemplateShop.ember")
  const tc = useTranslations("Categories")
  return (target: SlideTarget) => (target.kind === "category" ? tc(target.category) : t(`targets.${target.kind}`))
}

/** The three tiles (`emberTiles`): categories, or what the seller set. */
export function EmberCategoryTiles({
  slug,
  banners,
  products,
  saleRunning,
  mode,
}: {
  slug: string
  banners: ResolvedPromoBanner<string>[]
  products: GridItem[]
  saleRunning: boolean
  mode: TemplateMode
}) {
  const t = useTranslations("TemplateShop.ember")
  const targetName = useTargetName()
  const tiles = emberTiles(banners, products, saleRunning)
  if (tiles.length === 0) return null
  return (
    <ul aria-label={t("categories")} className={cn(BLOCK, "grid gap-[30px] @3xl/shop:grid-cols-3")}>
      {tiles.map((tile) => (
        <li key={tile.slot} className="aspect-square duration-300 motion-safe:hover:-translate-y-1.5">
          <EmberLink href={slideHref(catalogPath("ember", slug), tile.target)} mode={mode} className={cn(PICTURE_LINK, "bg-ember-soft")}>
            {tile.image ? (
              // eslint-disable-next-line @next/next/no-img-element -- Convex storage URL
              <img src={tile.image} alt="" loading="lazy" decoding="async" className={ZOOM} style={{ objectPosition: `${tile.focusX}% ${tile.focusY}%` }} />
            ) : null}
            <span className={PICTURE_BUTTON}>{tile.title ?? targetName(tile.target)}</span>
          </EmberLink>
        </li>
      ))}
    </ul>
  )
}

function Banner({ banner, base, saleRunning, mode, className }: { banner: ResolvedPromoBanner<string>; base: string; saleRunning: boolean; mode: TemplateMode; className: string }) {
  const targetName = useTargetName()
  const target = liveTarget(banner.target ?? { kind: "all" }, saleRunning)
  return (
    <div className={cn("bg-ember-soft", className)}>
      <EmberLink href={slideHref(base, target)} mode={mode} className={PICTURE_LINK} label={banner.title ?? targetName(target)}>
        {banner.image ? (
          // eslint-disable-next-line @next/next/no-img-element -- Convex storage URL
          <img src={banner.image} alt="" loading="lazy" decoding="async" className={ZOOM} style={{ objectPosition: `${banner.focusX}% ${banner.focusY}%` }} />
        ) : null}
        {banner.title ? <span className={PICTURE_BUTTON}>{banner.title}</span> : null}
      </EmberLink>
    </div>
  )
}

/** The seller's small card: the light box of a small product card, with their photo and title. */
function OwnCard({ banner, base, saleRunning, mode }: { banner: ResolvedPromoBanner<string> & { image: string }; base: string; saleRunning: boolean; mode: TemplateMode }) {
  const targetName = useTargetName()
  const target = liveTarget(banner.target ?? { kind: "all" }, saleRunning)
  const name = targetName(target)
  return (
    <EmberLink
      href={slideHref(base, target)}
      mode={mode}
      className="group flex h-full flex-col bg-ember-faint p-4 duration-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-safe:hover:-translate-y-2 @3xl/shop:p-[30px]"
    >
      <span className="relative block aspect-square overflow-hidden bg-ember-soft">
        {/* eslint-disable-next-line @next/next/no-img-element -- Convex storage URL */}
        <img src={banner.image} alt="" loading="lazy" decoding="async" className={ZOOM} style={{ objectPosition: `${banner.focusX}% ${banner.focusY}%` }} />
      </span>
      <span className="mt-3.5 block text-sm font-semibold break-words duration-300 group-hover:text-primary">{banner.title ?? name}</span>
      {banner.title && banner.title !== name ? <span className="block text-xs text-ember-grey">{name}</span> : null}
    </EmberLink>
  )
}

/**
 * The original's mosaic: the square banner on the left; two small cards (the
 * seller's, else products) over the wide banner on the right. Shown once the
 * seller added a photo to one of the four; a single banner takes the space
 * left.
 */
export function EmberBanners({
  slug,
  banners,
  products,
  currency,
  saleRunning,
  mode,
}: {
  slug: string
  banners: ResolvedPromoBanner<string>[]
  products: GridItem[]
  currency: Currency
  saleRunning: boolean
  mode: TemplateMode
}) {
  const square = banners.find((b) => b.slot === "square")
  const wide = banners.find((b) => b.slot === "wide")
  const cards = emberCards(banners, products)
  if (!square && !wide && !cards.some((c) => c.kind === "own")) return null
  const base = catalogPath("ember", slug)
  const side = Boolean(wide) || cards.length > 0
  return (
    <div className={cn(BLOCK, "grid gap-[30px]", square && side && "@3xl/shop:grid-cols-2")}>
      {square ? (
        <Banner banner={square} base={base} saleRunning={saleRunning} mode={mode} className={side ? "aspect-square" : "aspect-square @3xl/shop:aspect-[1048/420]"} />
      ) : null}
      {side ? (
        <div className="flex min-w-0 flex-col justify-between gap-[30px]">
          {cards.length > 0 ? (
            <ul className="grid grid-cols-2 gap-[30px]">
              {cards.map((card) => (
                <li key={card.kind === "own" ? card.slot : card.product._id} className="min-w-0">
                  {card.kind === "own" ? (
                    <OwnCard banner={card.banner} base={base} saleRunning={saleRunning} mode={mode} />
                  ) : (
                    <EmberShortCard {...emberCardProps(card.product, slug, currency)} />
                  )}
                </li>
              ))}
            </ul>
          ) : null}
          {wide ? <Banner banner={wide} base={base} saleRunning={saleRunning} mode={mode} className="aspect-[1048/334] w-full" /> : null}
        </div>
      ) : null}
    </div>
  )
}

/** "On Offer / Just In / Last Pieces": real products only; an empty column isn't shown. */
export function EmberProductColumns({ slug, products, currency }: { slug: string; products: GridItem[]; currency: Currency }) {
  const t = useTranslations("TemplateShop.ember")
  const skin = useShopSkin()
  const columns = columnProducts(products)
  if (columns.length === 0) return null
  const rows: ShopSkin = { ...skin, Card: EmberRowCard, listClasses: () => ({ list: "flex flex-col gap-[30px]", size: "default" }) }
  return (
    <ShopSkinProvider skin={rows}>
      <div className={cn(BLOCK, "grid gap-10 @3xl/shop:grid-cols-3 @3xl/shop:gap-[30px]")}>
        {columns.map((column) => (
          <section key={column.key} aria-label={t(`columns.${column.key}`)}>
            <h2 className="mb-[30px] text-lg font-semibold uppercase">{t(`columns.${column.key}`)}</h2>
            <ProductList slug={slug} currency={currency} products={column.items} />
          </section>
        ))}
      </div>
    </ShopSkinProvider>
  )
}

const TAB = "min-h-11 cursor-pointer border-2 px-5 text-xs text-ember-grey duration-300 hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"

/** The Featured section: category tabs over the shelf cards, then "Load More". */
export function EmberFeaturedList({ products, slug, currency }: SectionListProps) {
  const t = useTranslations("TemplateShop.ember")
  const tc = useTranslations("Categories")
  const skin = useShopSkin()
  const [picked, setPicked] = useState<Category | null>(null)
  const [shown, setShown] = useState(EMBER_FEATURED_STEP)
  const categories = [...new Set(products.map((p) => p.category))]
  const current = picked && categories.includes(picked) ? picked : null
  const matching = current ? products.filter((p) => p.category === current) : products

  const pick = (category: Category | null) => {
    setPicked(category)
    setShown(EMBER_FEATURED_STEP)
  }

  return (
    <div className="flex flex-col gap-[30px]">
      {categories.length > 1 ? (
        <div role="group" aria-label={t("categories")} className="flex flex-wrap justify-center gap-3">
          {[null, ...categories].map((category) => (
            <button
              key={category ?? "all"}
              type="button"
              aria-pressed={current === category}
              onClick={() => pick(category)}
              className={cn(TAB, current === category ? "border-primary text-primary" : "border-[#f7f7f9]")}
            >
              {category ? tc(category) : t("allTab")}
            </button>
          ))}
        </div>
      ) : null}
      <ShopSkinProvider skin={{ ...skin, Card: EmberShelfCard }}>
        <ProductList slug={slug} currency={currency} products={matching.slice(0, shown)} />
      </ShopSkinProvider>
      {matching.length > shown ? (
        <button
          type="button"
          onClick={() => setShown((n) => n + EMBER_FEATURED_STEP)}
          className="mx-auto mt-3 min-h-14 w-[170px] cursor-pointer bg-primary text-xs font-semibold text-primary-foreground duration-300 hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {t("loadMore")}
        </button>
      ) : null}
    </div>
  )
}

/** The seller's category sections, as the original's row of small cards. */
export function EmberCategoryList({ products, slug, currency }: SectionListProps) {
  const skin = useShopSkin()
  return (
    <ShopSkinProvider skin={{ ...skin, Card: EmberShortCard }}>
      <ProductList slug={slug} currency={currency} products={products} />
    </ShopSkinProvider>
  )
}
