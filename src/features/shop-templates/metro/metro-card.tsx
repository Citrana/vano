"use client"

import { ImageIcon, Share2Icon, TagIcon } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import Link from "next/link"
import type { CSSProperties, ReactNode } from "react"
import { cn } from "cn"
import { formatMoney, type Currency } from "../../../../convex/lib/money"
import type { PublicSale } from "../../../../convex/lib/sales/active"
import { cardBadge, type CardBadge } from "@/features/public/card-badge"
import { useShopOrder } from "@/features/public/order-context"
import { CardOrderButton, CardShareButton, useCardOrder } from "@/features/public/product-card"
import type { ProductCardProps } from "@/features/public/shop-skin"
import { useShare } from "@/features/public/use-share"
import { WhatsAppIcon } from "@/features/public/whatsapp-icon"
import { productUrl } from "@/lib/site"
import { METRO_TITLE } from "./fonts"

/** Square buttons (the template's flat style). */
const SQUARE = { "--shop-btn-radius": "0" } as CSSProperties

/** One row of the slide-up panel (the original's "Compare / Add to Cart / View Details / Add to Wish List" rows). */
const PANEL_ROW =
  "flex w-full items-center justify-end gap-2 border-b border-b-gray-200 pb-1 text-sm font-normal text-metro-grey duration-300 hover:border-b-primary hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"

/**
 * Metro's product card (the original template's card, CLAUDE.md "Shop
 * templates"): a square photo tile (the photo fills it, a recorded Metro
 * exception) with one flat ink badge 92×35 at top-6 / left-8, a white
 * panel that slides up on hover (0.7s) with Order on WhatsApp / View
 * Details / Share rows, then the bordered info part: the name (Poppins
 * text-lg bold) with the price on its right (#767676, 14px; on sale the
 * sale price then the normal one crossed out) and the colours line. On
 * touch screens (no hover) a compact Order + share row sits under it.
 */
export function MetroCard({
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
  const tm = useTranslations("TemplateShop.metro")
  const locale = useLocale()
  const order = useShopOrder()
  const badge = cardBadge({ soldOut, sale, isNew, highlight, fewLeft, condition })
  const shown = formatMoney(sale ? sale.price : price, currency, locale)
  const actions = productId !== undefined && order !== null

  return (
    <article className="group relative w-full has-[[data-card-link]:focus-visible]:outline-2 has-[[data-card-link]:focus-visible]:outline-offset-2 has-[[data-card-link]:focus-visible]:outline-ring">
      <div className="relative aspect-square max-h-80 max-w-80 overflow-y-hidden">
        {coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- Convex storage URL
          <img src={coverUrl} alt="" loading="lazy" decoding="async" className={cn("size-full object-cover", soldOut && "opacity-60 grayscale")} />
        ) : (
          <div className="flex size-full items-center justify-center bg-metro-soft-2 text-metro-grey">
            <ImageIcon className="size-8" aria-hidden />
          </div>
        )}
        {badge ? (
          <div className="pointer-events-none absolute top-6 left-8">
            <MetroBadge badge={badge} />
          </div>
        ) : null}
        {actions ? (
          // Mouse screens: the panel slides up from under the photo (and on keyboard focus).
          <div className="absolute -bottom-[130px] z-10 hidden h-32 w-full bg-white duration-700 group-focus-within:bottom-0 group-hover:bottom-0 motion-reduce:duration-0 [@media(hover:hover)]:block">
            <ul className={cn(METRO_TITLE, "flex size-full flex-col items-end justify-center gap-2 border-r border-l px-2")}>
              <li className="w-full">
                <OrderRow productId={productId} name={name} price={price} sale={sale} soldOut={soldOut} productCode={productCode} colors={colors} />
              </li>
              <li className="w-full">
                <Link href={href} className={PANEL_ROW}>
                  {tm("viewDetails")}
                  <TagIcon className="size-4" aria-hidden />
                </Link>
              </li>
              <li className="w-full">
                <ShareRow productId={productId} name={name} />
              </li>
            </ul>
          </div>
        ) : null}
      </div>
      <div className="flex max-w-80 flex-col gap-1 border border-t-0 px-4 py-6">
        <div className={cn(METRO_TITLE, "flex items-center justify-between gap-2")}>
          <Link
            href={href}
            data-card-link=""
            aria-label={`${name}, ${shown}`}
            className="min-w-0 outline-none after:absolute after:inset-0 after:content-['']"
          >
            <h3 className="truncate text-lg font-bold text-primary">{name}</h3>
          </Link>
          <MetroPrice price={price} sale={sale} currency={currency} />
        </div>
        {colors.length > 0 ? (
          <p className="truncate text-[14px] text-metro-grey">
            <span className="sr-only">{t("colorsLabel")}: </span>
            {colors.join(", ")}
          </p>
        ) : null}
        {actions ? (
          // Touch screens: Order and share under the price (the panel needs a mouse).
          <div className="relative z-10 mt-3 flex gap-2 [@media(hover:hover)]:hidden">
            <div className="min-w-0 flex-1">
              <CardOrderButton productId={productId} name={name} price={price} sale={sale} soldOut={soldOut} productCode={productCode} colors={colors} radius={SQUARE} />
            </div>
            <CardShareButton productId={productId} name={name} className="size-11 rounded-none" />
          </div>
        ) : null}
      </div>
    </article>
  )
}

/** The price in the template's style; on sale the sale price, then the normal price crossed out. */
export function MetroPrice({ price, sale, currency, className }: { price: number; sale: PublicSale | null | undefined; currency: Currency; className?: string }) {
  const t = useTranslations("Public")
  const locale = useLocale()
  if (!sale) return <p className={cn("shrink-0 text-[14px] text-metro-grey", className)}>{formatMoney(price, currency, locale)}</p>
  return (
    <p className={cn("flex shrink-0 items-baseline gap-1.5 text-[14px]", className)}>
      <span className="sr-only">{t("salePriceLabel")}</span>
      <span className="font-semibold text-primary">{formatMoney(sale.price, currency, locale)}</span>
      <span className="sr-only">{t("normalPriceLabel")}</span>
      <s className="text-metro-grey">{formatMoney(sale.original, currency, locale)}</s>
    </p>
  )
}

/** The panel's "Order on WhatsApp" row (the shared order rules, `useCardOrder`). */
function OrderRow(props: { productId: string; name: string; price: number; sale: PublicSale | null; soldOut: boolean; productCode: string | null; colors?: string[] }) {
  const t = useTranslations("Public")
  const order = useCardOrder(props)
  if (!order) return null
  const content: ReactNode =
    order.state === "soldOut" ? (
      t("orderSoldOut")
    ) : (
      <>
        {t(`orderLabels.${order.label}`)}
        <WhatsAppIcon className="size-4" />
      </>
    )
  if (order.state === "ready") {
    return (
      <a href={order.href} target="_blank" rel="noopener noreferrer" aria-label={order.ariaLabel} onClick={order.onClick} className={PANEL_ROW}>
        {content}
      </a>
    )
  }
  return <span className={cn(PANEL_ROW, order.state === "soldOut" && "cursor-not-allowed")}>{content}</span>
}

/** The panel's "Share" row (the phone's share sheet, else "Link copied"). */
function ShareRow({ productId, name }: { productId: string; name: string }) {
  const tm = useTranslations("TemplateShop.metro")
  const t = useTranslations("Public")
  const order = useShopOrder()
  const share = useShare()
  if (!order) return null
  const content = (
    <>
      {tm("share")}
      <Share2Icon className="size-4" aria-hidden />
    </>
  )
  if (order.preview) return <span className={PANEL_ROW}>{content}</span>
  return (
    <button
      type="button"
      aria-label={t("shareProduct", { product: name })}
      onClick={() => void share({ title: name, url: order.demo ? `${window.location.origin}/${order.slug}/${productId}` : productUrl(order.slug, productId) })}
      className={PANEL_ROW}
    >
      {content}
    </button>
  )
}

/** The original's badge (ink, 92×35, text-base semibold, darker on hover), for every Shopvano badge. */
export function MetroBadge({ badge }: { badge: CardBadge }) {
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
    <div className="flex h-[35px] min-w-[92px] items-center justify-center bg-primary px-3 text-base font-semibold text-primary-foreground duration-300 hover:bg-black">
      {label}
    </div>
  )
}
