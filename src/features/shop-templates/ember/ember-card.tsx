"use client"

import { ImageIcon, Share2Icon, ZoomInIcon } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import Link from "next/link"
import { cn } from "cn"
import { formatMoney, type Currency } from "../../../../convex/lib/money"
import type { PublicSale } from "../../../../convex/lib/sales/active"
import { cardBadge, type CardBadge } from "@/features/public/card-badge"
import { useShopOrder } from "@/features/public/order-context"
import { useCardOrder } from "@/features/public/product-card"
import type { GridItem } from "@/features/public/product-grid"
import type { ProductCardProps } from "@/features/public/shop-skin"
import { useShare } from "@/features/public/use-share"
import { WhatsAppIcon } from "@/features/public/whatsapp-icon"
import { productUrl } from "@/lib/site"

/**
 * Ember's product cards, one per place of the original design:
 * - `EmberCard` (Recent Products): rounded, soft shadow, lifts on hover,
 *   round actions over the photo;
 * - `EmberShelfCard` (the tabbed shelf): a square-cornered white card;
 * - `EmberShortCard` (small cards beside the banners, category sections);
 * - `EmberRowCard` (the three columns): a thumbnail beside the details;
 * - `EmberGridCard` (the Shop page): the photo and details, no card.
 * Product photos are whole on a soft grey tile. Ratings, wishlist, cart,
 * quick view and price alerts of the original are left out.
 */

type Details = ProductCardProps

/** A shop product as a card's props. */
export function emberCardProps(p: GridItem, slug: string, currency: Currency): ProductCardProps {
  return {
    href: `/${slug}/${p._id}`,
    productId: p._id,
    name: p.name,
    price: p.price,
    currency,
    category: p.category,
    summary: p.summary ?? null,
    coverUrl: p.coverUrl,
    soldOut: p.soldOut,
    sale: p.sale ?? null,
    isNew: p.isNew ?? false,
    fewLeft: p.fewLeft ?? false,
    condition: p.condition ?? null,
    productCode: p.code ?? null,
    sizes: p.sizes,
    colors: p.colors,
  }
}

const CARD_FOCUS = "has-[[data-card-link]:focus-visible]:outline-2 has-[[data-card-link]:focus-visible]:outline-offset-2 has-[[data-card-link]:focus-visible]:outline-ring"

function Photo({ coverUrl, soldOut, className }: { coverUrl: string | null; soldOut: boolean; className?: string }) {
  return (
    <span className={cn("flex aspect-square w-full items-center justify-center overflow-hidden bg-ember-soft", className)}>
      {coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- Convex storage URL
        <img src={coverUrl} alt="" loading="lazy" decoding="async" className={cn("size-full object-contain", soldOut && "opacity-60 grayscale")} />
      ) : (
        <ImageIcon className="size-8 text-ember-grey" aria-hidden />
      )}
    </span>
  )
}

/** The one badge of a card (`cardBadge`), a small accent label on the photo. */
function Badge({ props }: { props: Details }) {
  const t = useTranslations("Public")
  const badge: CardBadge | null = cardBadge({
    soldOut: props.soldOut,
    sale: props.sale ?? null,
    isNew: props.isNew ?? false,
    highlight: props.highlight ?? null,
    fewLeft: props.fewLeft ?? false,
    condition: props.condition ?? null,
  })
  if (!badge) return null
  const label = {
    soldOut: () => t("soldOut"),
    salePercent: () => t("saleBadge", { percent: badge.kind === "salePercent" ? badge.percent : 0 }),
    saleLabel: () => t("saleLabel"),
    new: () => t("newBadge"),
    highlight: () => (badge.kind === "highlight" ? badge.label : ""),
    fewLeft: () => t("fewLeft"),
    thrift: () => t("conditions.thrift"),
  }[badge.kind]()
  return (
    <span className={cn("pointer-events-none absolute top-2.5 left-2.5 z-[1] rounded-[3px] px-2 py-1 text-[11px] font-semibold", badge.kind === "soldOut" ? "bg-ember-ink text-white" : "bg-primary text-primary-foreground")}>
      {label}
    </span>
  )
}

export function EmberPrice({ price, sale, currency, className }: { price: number; sale?: PublicSale | null; currency: Currency; className?: string }) {
  const t = useTranslations("Public")
  const locale = useLocale()
  if (!sale) return <span className={cn("font-semibold", className)}>{formatMoney(price, currency, locale)}</span>
  return (
    <span className={cn("flex flex-wrap items-baseline gap-x-3 font-semibold", className)}>
      <span className="sr-only">{t("salePriceLabel")}</span>
      <span>{formatMoney(sale.price, currency, locale)}</span>
      <span className="sr-only">{t("normalPriceLabel")}</span>
      <s className="text-[0.85em] font-normal text-ember-grey">{formatMoney(sale.original, currency, locale)}</s>
    </span>
  )
}

function CardLink({ props, className }: { props: Details; className?: string }) {
  const locale = useLocale()
  const shown = formatMoney(props.sale ? props.sale.price : props.price, props.currency, locale)
  return (
    <Link
      href={props.href}
      data-card-link=""
      aria-label={`${props.name}, ${shown}`}
      className={cn("outline-none duration-500 after:absolute after:inset-0 after:content-[''] hover:text-primary", className)}
    >
      {props.name}
    </Link>
  )
}

/** The round action buttons: View, Order on WhatsApp, Share. */
const ACTION = "flex size-11 items-center justify-center rounded-full bg-white text-ember-ink shadow-[0_3px_7px_rgba(0,0,0,0.12)] duration-300 hover:bg-primary hover:text-primary-foreground focus-visible:outline-2 focus-visible:outline-ring @3xl/shop:size-10"

function Actions({ props, className }: { props: Details; className?: string }) {
  const t = useTranslations("TemplateShop.ember")
  const tp = useTranslations("Public")
  const shop = useShopOrder()
  const share = useShare()
  const order = useCardOrder({
    productId: props.productId ?? "",
    name: props.name,
    price: props.price,
    sale: props.sale ?? null,
    soldOut: props.soldOut,
    productCode: props.productCode ?? null,
    colors: props.colors,
  })
  if (!shop || !props.productId) return null
  const productId = props.productId

  return (
    <ul className={cn("relative z-10 flex justify-center gap-2", className)}>
      <li>
        <Link href={props.href} aria-label={t("view", { product: props.name })} tabIndex={shop.preview ? -1 : undefined} className={ACTION}>
          <ZoomInIcon className="size-4" aria-hidden />
        </Link>
      </li>
      {order?.state === "ready" ? (
        <li>
          <a href={order.href} target="_blank" rel="noopener noreferrer" aria-label={order.ariaLabel} title={tp(`orderLabels.${order.label}`)} onClick={order.onClick} className={ACTION}>
            <WhatsAppIcon className="size-4" />
          </a>
        </li>
      ) : order && order.state !== "soldOut" ? (
        <li>
          <span className={ACTION}>
            <WhatsAppIcon className="size-4" />
          </span>
        </li>
      ) : null}
      <li>
        <button
          type="button"
          aria-label={tp("shareProduct", { product: props.name })}
          tabIndex={shop.preview ? -1 : undefined}
          onClick={() =>
            shop.preview
              ? undefined
              : void share({ title: props.name, url: shop.demo ? `${window.location.origin}/${shop.slug}/${productId}` : productUrl(shop.slug, productId) })
          }
          className={ACTION}
        >
          <Share2Icon className="size-4" aria-hidden />
        </button>
      </li>
    </ul>
  )
}

/** Over the photo for a mouse (and keyboard focus), under the details on touch screens. */
function HoverActions({ props }: { props: Details }) {
  return (
    <div className="pointer-events-none absolute inset-0 hidden items-center justify-center opacity-0 duration-300 group-focus-within:opacity-100 group-hover:opacity-100 motion-safe:scale-90 motion-safe:group-focus-within:scale-100 motion-safe:group-hover:scale-100 [@media(hover:hover)]:flex">
      <Actions props={props} className="pointer-events-auto" />
    </div>
  )
}

function TouchActions({ props, className }: { props: Details; className?: string }) {
  return <Actions props={props} className={cn("[@media(hover:hover)]:hidden", className)} />
}

function CategoryName({ props }: { props: Details }) {
  const tc = useTranslations("Categories")
  return props.category ? <span className="block text-xs text-ember-grey">{tc(props.category)}</span> : null
}

export function EmberCard(props: ProductCardProps) {
  return (
    <article
      className={cn(
        "group relative flex h-full flex-col overflow-hidden rounded-[15px] bg-white shadow-[0_2px_12px_rgba(36,37,38,0.09)] duration-300 motion-safe:hover:-translate-y-1.5",
        CARD_FOCUS,
      )}
    >
      <div className="relative">
        <Photo coverUrl={props.coverUrl} soldOut={props.soldOut} />
        <Badge props={props} />
        <HoverActions props={props} />
      </div>
      <div className="flex flex-col p-3.5">
        <CategoryName props={props} />
        <div className="flex items-start justify-between gap-3">
          <h3 className="min-w-0 text-sm leading-6 font-semibold">
            <CardLink props={props} />
          </h3>
          <EmberPrice price={props.price} sale={props.sale} currency={props.currency} className="shrink-0 flex-col items-end gap-y-0 text-base text-primary" />
        </div>
        {props.summary ? <p className="mt-1.5 line-clamp-2 text-xs text-ember-grey">{props.summary}</p> : null}
        <TouchActions props={props} className="mt-3 justify-start" />
      </div>
    </article>
  )
}

export function EmberShelfCard(props: ProductCardProps) {
  return (
    <article className={cn("group relative flex h-full flex-col bg-white p-5 shadow-[0_0_8px_rgba(0,0,0,0.06)] duration-700 motion-safe:hover:-translate-y-1.5", CARD_FOCUS)}>
      <div className="relative">
        <Photo coverUrl={props.coverUrl} soldOut={props.soldOut} />
        <Badge props={props} />
        <HoverActions props={props} />
      </div>
      <div className="mt-3.5 flex flex-col">
        <CategoryName props={props} />
        <h3 className="mb-1 text-sm font-semibold">
          <CardLink props={props} />
        </h3>
        <EmberPrice price={props.price} sale={props.sale} currency={props.currency} className="text-sm" />
        <TouchActions props={props} className="mt-3 justify-start" />
      </div>
    </article>
  )
}

export function EmberShortCard(props: ProductCardProps) {
  return (
    <article className={cn("group relative flex h-full flex-col bg-ember-faint p-4 duration-700 motion-safe:hover:-translate-y-2 @3xl/shop:p-[30px]", CARD_FOCUS)}>
      <div className="relative">
        <Photo coverUrl={props.coverUrl} soldOut={props.soldOut} />
        <Badge props={props} />
      </div>
      <div className="mt-3.5 flex flex-col">
        <EmberPrice price={props.price} sale={props.sale} currency={props.currency} className="text-xs text-primary" />
        <h3 className="text-sm font-semibold">
          <CardLink props={props} />
        </h3>
        <CategoryName props={props} />
      </div>
    </article>
  )
}

export function EmberRowCard(props: ProductCardProps) {
  return (
    <article className={cn("group relative flex items-start gap-5", CARD_FOCUS)}>
      <Photo coverUrl={props.coverUrl} soldOut={props.soldOut} className="size-[110px] shrink-0" />
      <div className="flex min-w-0 flex-col pt-1">
        <CategoryName props={props} />
        <h3 className="mb-1 text-sm font-semibold">
          <CardLink props={props} />
        </h3>
        <EmberPrice price={props.price} sale={props.sale} currency={props.currency} className="text-sm" />
      </div>
    </article>
  )
}

/** The Shop page's card; `list` puts the photo beside the details (the original's list view). */
export function EmberGridCard({ list = false, ...props }: ProductCardProps & { list?: boolean }) {
  return (
    <article className={cn("group relative flex", list ? "flex-col gap-4 @xl/shop:flex-row" : "flex-col", CARD_FOCUS)}>
      <div className={cn("relative", list && "w-full shrink-0 @xl/shop:w-56")}>
        <Photo coverUrl={props.coverUrl} soldOut={props.soldOut} />
        <Badge props={props} />
        <HoverActions props={props} />
      </div>
      <div className={cn("flex min-w-0 flex-col px-4 py-3", list && "@xl/shop:px-0")}>
        <CategoryName props={props} />
        <h3 className="mb-1 text-sm font-semibold">
          <CardLink props={props} />
        </h3>
        <EmberPrice price={props.price} sale={props.sale} currency={props.currency} className="text-sm" />
        {list && props.summary ? <p className="mt-2 text-xs leading-relaxed text-ember-grey">{props.summary}</p> : null}
        <TouchActions props={props} className="mt-3 justify-start" />
      </div>
    </article>
  )
}
