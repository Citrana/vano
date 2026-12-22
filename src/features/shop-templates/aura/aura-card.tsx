"use client"

import { ImageIcon } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import Link from "next/link"
import type { CSSProperties } from "react"
import { cn } from "cn"
import { useColorLabel } from "@/lib/use-color-label"
import { colorSwatch } from "../../../../convex/lib/colorSwatches"
import { formatMoney } from "../../../../convex/lib/money"
import { cardBadge, type CardBadge } from "@/features/public/card-badge"
import { useShopOrder } from "@/features/public/order-context"
import { CardOrderButton, CardShareButton } from "@/features/public/product-card"
import type { ProductCardProps } from "@/features/public/shop-skin"

const ROUNDED = { "--shop-btn-radius": "0.375rem" } as CSSProperties

/**
 * Aura's product card (the original's, CLAUDE.md "Shop templates"): a soft
 * grey tile with the whole photo set inside it, growing on hover, then the
 * name and the price in small slate text (colour dots where the original
 * had stars: Shopvano has no ratings). Shopvano adds one badge, and Order on
 * WhatsApp + share: over the tile on hover with a mouse, under the card on
 * touch screens.
 */
export function AuraCard({
  productId,
  href,
  name,
  price,
  currency,
  soldOut,
  coverUrl,
  sale = null,
  fewLeft = false,
  isNew = false,
  highlight = null,
  colors = [],
  condition = null,
  productCode = null,
}: ProductCardProps) {
  const t = useTranslations("Public")
  const locale = useLocale()
  const order = useShopOrder()
  const colorName = useColorLabel()
  const badge = cardBadge({ soldOut, sale, isNew, highlight, fewLeft, condition })
  const shown = formatMoney(sale ? sale.price : price, currency, locale)
  const actions = productId !== undefined && order !== null
  const swatches = colors.flatMap((color) => {
    const swatch = colorSwatch(color)
    return swatch ? [{ color, swatch }] : []
  })
  const buttons = actions ? (
    <div className="flex gap-2">
      <div className="min-w-0 flex-1">
        <CardOrderButton productId={productId} name={name} price={price} sale={sale} soldOut={soldOut} productCode={productCode} colors={colors} radius={ROUNDED} />
      </div>
      <CardShareButton productId={productId} name={name} className="size-11 rounded-md bg-white" />
    </div>
  ) : null

  return (
    <article className="group relative flex w-full flex-col @min-[40rem]/shop:w-60">
      <div className="relative flex h-40 items-center justify-center overflow-hidden rounded-lg bg-aura-tile has-[[data-card-link]:focus-visible]:outline-2 @min-[40rem]/shop:h-68">
        {coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- Convex storage URL
          <img
            src={coverUrl}
            alt=""
            loading="lazy"
            decoding="async"
            className={cn("max-h-30 w-auto max-w-[80%] rounded-md object-contain duration-300 motion-safe:transition-transform motion-safe:group-hover:scale-115 @min-[40rem]/shop:max-h-40", soldOut && "opacity-60 grayscale")}
          />
        ) : (
          <ImageIcon className="size-8 text-slate-400" aria-hidden />
        )}
        {badge ? <AuraBadge badge={badge} /> : null}
        {actions ? (
          // Mouse screens: over the bottom of the tile on hover and keyboard focus.
          <div className="absolute inset-x-2 bottom-2 z-10 hidden opacity-0 duration-300 group-focus-within:opacity-100 group-hover:opacity-100 motion-safe:transition-opacity [@media(hover:hover)]:block">
            {buttons}
          </div>
        ) : null}
      </div>
      <div className="flex justify-between gap-3 pt-2 text-sm text-slate-800">
        <div className="min-w-0">
          <Link
            href={href}
            data-card-link=""
            aria-label={`${name}, ${shown}`}
            className="outline-none after:absolute after:inset-0 after:content-[''] focus-visible:underline"
          >
            <h3 className="line-clamp-2 font-normal">{name}</h3>
          </Link>
          {swatches.length > 0 ? (
            <ul aria-label={t("colorsLabel")} className="mt-1 flex items-center gap-1">
              {swatches.slice(0, 5).map(({ color, swatch }) => (
                // The swatch is the seller's colour, drawn as data (not a theme colour).
                <li key={color} title={colorName(color)} aria-label={colorName(color)} className="size-3 rounded-full ring-1 ring-slate-900/15" style={{ background: swatch }} />
              ))}
            </ul>
          ) : null}
        </div>
        <p className="shrink-0 text-right">
          {sale ? <span className="sr-only">{t("salePriceLabel")}</span> : null}
          <span>{shown}</span>
          {sale ? (
            <>
              <span className="sr-only">{t("normalPriceLabel")}</span>
              <s className="block text-xs text-slate-500">{formatMoney(sale.original, currency, locale)}</s>
            </>
          ) : null}
        </p>
      </div>
      {actions ? <div className="relative z-10 mt-2 [@media(hover:hover)]:hidden">{buttons}</div> : null}
    </article>
  )
}

/** One badge on the tile's corner, in the original's small pill style. */
function AuraBadge({ badge }: { badge: CardBadge }) {
  const t = useTranslations("Public")
  const label = (() => {
    switch (badge.kind) {
      case "soldOut":
        return t("soldOut")
      case "salePercent":
        return t("saleBadge", { percent: badge.percent })
      case "saleLabel":
        return t("saleLabel")
      case "new":
        return t("newBadge")
      case "highlight":
        return badge.label
      case "fewLeft":
        return t("fewLeft")
      case "thrift":
        return t("conditions.thrift")
    }
  })()
  return (
    <span className={cn("pointer-events-none absolute top-2 left-2 rounded-full px-2.5 py-0.5 text-xs font-semibold text-white", badge.kind === "soldOut" ? "bg-slate-700" : "bg-green-700")}>
      {label}
    </span>
  )
}
