"use client"

import { EyeIcon, ImageIcon, Share2Icon } from "lucide-react"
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
import { VOLT_HEAD } from "./fonts"

/**
 * Volt's product cards, one per place of the original design:
 * - `VoltCard` (the tabbed list, sections, the Shop page): a bordered card,
 *   the photo on top with a round badge, the category, the name and the
 *   prices centred; on hover the actions drop out below the card;
 * - `VoltMiniCard` (the carousel and the second shelf): the photo beside the
 *   details;
 * - `VoltSideCard` (sidebar lists): a thumbnail and the details.
 * Product photos are whole on a soft tile. The original's cart, ratings,
 * compare and wishlist are left out: the actions are Order on WhatsApp,
 * View and Share.
 */

type Details = ProductCardProps

/** A shop product as a card's props. */
export function voltCardProps(p: GridItem, slug: string, currency: Currency): ProductCardProps {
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

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
const CARD_FOCUS = "has-[[data-card-link]:focus-visible]:outline-2 has-[[data-card-link]:focus-visible]:outline-offset-2 has-[[data-card-link]:focus-visible]:outline-ring"

/** The photo tile: 5:4 like the original's, the whole photo on a soft ground. */
function Photo({ coverUrl, soldOut, className }: { coverUrl: string | null; soldOut: boolean; className?: string }) {
  return (
    <span className={cn("flex aspect-[5/4] w-full items-center justify-center overflow-hidden bg-volt-soft", className)}>
      {coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- Convex storage URL
        <img
          src={coverUrl}
          alt=""
          loading="lazy"
          decoding="async"
          className={cn("size-full object-contain duration-500 motion-safe:group-hover:scale-105", soldOut && "opacity-60 grayscale")}
        />
      ) : (
        <ImageIcon className="size-8 text-volt-grey" aria-hidden />
      )}
    </span>
  )
}

/** The one badge of a card (`cardBadge`), as the original's round "New" / "Sale" disc. */
export function VoltBadge({ props, className }: { props: Pick<Details, "soldOut" | "sale" | "isNew" | "highlight" | "fewLeft" | "condition">; className?: string }) {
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
  const tone = badge.kind === "soldOut" ? "bg-volt-ink text-white" : badge.kind === "salePercent" || badge.kind === "saleLabel" ? "bg-volt-hot text-volt-hot-foreground" : "bg-primary text-primary-foreground"
  return (
    <span
      className={cn(
        "pointer-events-none absolute top-3 right-3 z-[1] flex size-12 items-center justify-center rounded-full p-1 text-center text-[11px] leading-tight font-bold @volt-md/shop:top-5 @volt-md/shop:right-5 @volt-md/shop:size-[60px] @volt-md/shop:text-xs",
        VOLT_HEAD,
        tone,
        className,
      )}
    >
      {label}
    </span>
  )
}

/** The original's prices: the old one crossed out, then the one to pay (in the accent when it reads). */
export function VoltPrice({ price, sale, currency, className }: { price: number; sale?: PublicSale | null; currency: Currency; className?: string }) {
  const t = useTranslations("Public")
  const locale = useLocale()
  const pay = "text-(--shop-price)"
  if (!sale) return <span className={cn("text-lg font-medium", pay, className)}>{formatMoney(price, currency, locale)}</span>
  return (
    <span className={cn("inline-flex flex-wrap items-baseline justify-center gap-x-2 text-lg", className)}>
      <span className="sr-only">{t("normalPriceLabel")}</span>
      <del className="text-volt-grey">{formatMoney(sale.original, currency, locale)}</del>
      <span className="sr-only">{t("salePriceLabel")}</span>
      <span className={cn("font-medium", pay)}>{formatMoney(sale.price, currency, locale)}</span>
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
      className={cn("outline-none duration-300 after:absolute after:inset-0 after:content-[''] hover:text-(--shop-price)", className)}
    >
      {props.name}
    </Link>
  )
}

function CategoryName({ props, className }: { props: Details; className?: string }) {
  const tc = useTranslations("Categories")
  return props.category ? <span className={cn("block text-sm text-volt-grey", className)}>{tc(props.category)}</span> : null
}

const ROUND = cn(
  "flex size-11 items-center justify-center rounded-full border border-volt-line bg-white text-volt-ink duration-300 hover:bg-primary hover:text-primary-foreground @volt-md/shop:size-[34px]",
  FOCUS,
)

/** Order on WhatsApp, View and Share: the original's "Add to cart" row. */
function Actions({ props, className }: { props: Details; className?: string }) {
  const t = useTranslations("TemplateShop.volt")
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
  const pill = cn("inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-normal text-primary-foreground duration-300 hover:bg-volt-hot hover:text-volt-hot-foreground", VOLT_HEAD, FOCUS)

  return (
    <div className={cn("relative z-10 flex flex-col items-center gap-3", className)}>
      {order?.state === "ready" ? (
        <a href={order.href} target="_blank" rel="noopener noreferrer" aria-label={order.ariaLabel} onClick={order.onClick} className={pill}>
          <WhatsAppIcon className="size-4" />
          {tp(`orderLabels.${order.label}`)}
        </a>
      ) : order && order.state !== "soldOut" ? (
        <span className={pill}>
          <WhatsAppIcon className="size-4" />
          {tp(`orderLabels.${order.label}`)}
        </span>
      ) : null}
      <div className="flex items-center gap-3">
        <Link href={props.href} aria-label={t("view", { product: props.name })} tabIndex={shop.preview ? -1 : undefined} className={ROUND}>
          <EyeIcon className="size-4" aria-hidden />
        </Link>
        <button
          type="button"
          aria-label={tp("shareProduct", { product: props.name })}
          tabIndex={shop.preview ? -1 : undefined}
          onClick={() =>
            shop.preview ? undefined : void share({ title: props.name, url: shop.demo ? `${window.location.origin}/${shop.slug}/${productId}` : productUrl(shop.slug, productId) })
          }
          className={ROUND}
        >
          <Share2Icon className="size-4" aria-hidden />
        </button>
      </div>
    </div>
  )
}

/**
 * The actions: under the card on touch screens; for a mouse (and keyboard
 * focus) they drop out below it as the original's panel, a box continuing
 * the card's border.
 */
function ActionsPanel({ props, className }: { props: Details; className?: string }) {
  return (
    <div
      className={cn(
        "px-4 pt-0 pb-4",
        `volt-hover:pointer-events-none volt-hover:absolute volt-hover:top-full volt-hover:right-0 volt-hover:left-0 volt-hover:z-20 volt-hover:border volt-hover:border-t-0 volt-hover:border-volt-line volt-hover:bg-white volt-hover:pt-0 volt-hover:opacity-0 volt-hover:duration-300 volt-hover:group-focus-within:pointer-events-auto volt-hover:group-focus-within:opacity-100 volt-hover:group-hover:pointer-events-auto volt-hover:group-hover:opacity-100`,
        className,
      )}
    >
      <Actions props={props} />
    </div>
  )
}

/** The round "view" button that appears over the photo on hover, as the original's eye. */
function EyeOverlay({ props }: { props: Details }) {
  const t = useTranslations("TemplateShop.volt")
  return (
    <span aria-hidden className={cn("pointer-events-none absolute inset-0 hidden items-center justify-center bg-white/20 opacity-0 duration-500 group-hover:opacity-100", `volt-hover:flex`)}>
      <span className="flex size-[50px] items-center justify-center rounded-full bg-primary text-primary-foreground">
        <EyeIcon className="size-4" />
        <span className="sr-only">{t("view", { product: props.name })}</span>
      </span>
    </span>
  )
}

/** A card of the grid (`list` = the Shop page's list view: the photo beside the details). */
export function VoltCard({ list = false, ...props }: ProductCardProps & { list?: boolean }) {
  return (
    <article className={cn("group relative h-full", CARD_FOCUS)}>
      <div
        className={cn(
          "flex h-full flex-col rounded-[10px] border border-volt-line bg-white",
          `volt-hover:group-focus-within:rounded-b-none volt-hover:group-focus-within:border-b-transparent volt-hover:group-hover:rounded-b-none volt-hover:group-hover:border-b-transparent`,
          list && "@volt-md/shop:flex-row",
        )}
      >
        <div className={cn("relative overflow-hidden rounded-t-[10px]", list && "@volt-md/shop:w-72 @volt-md/shop:shrink-0 @volt-md/shop:rounded-l-[10px] @volt-md/shop:rounded-tr-none")}>
          <Photo coverUrl={props.coverUrl} soldOut={props.soldOut} />
          <VoltBadge props={props} />
          <EyeOverlay props={props} />
        </div>
        <div className={cn("flex flex-1 flex-col p-4 text-center", list && "@volt-md/shop:items-start @volt-md/shop:justify-center @volt-md/shop:text-left")}>
          <CategoryName props={props} className="mb-2" />
          <h3 className={cn("mb-2 text-xl leading-tight font-medium text-volt-ink @volt-lg/shop:text-2xl", VOLT_HEAD)}>
            <CardLink props={props} />
          </h3>
          <VoltPrice price={props.price} sale={props.sale} currency={props.currency} className={cn(list && "@volt-md/shop:justify-start")} />
          {list && props.summary ? <p className="mt-2 line-clamp-3 text-sm text-volt-grey">{props.summary}</p> : null}
        </div>
      </div>
      <ActionsPanel props={props} />
    </article>
  )
}

/** The photo beside the details: the carousel and the second shelf of the home page. */
export function VoltMiniCard(props: ProductCardProps) {
  return (
    <article className={cn("group relative h-full", CARD_FOCUS)}>
      <div
        className={cn(
          "grid h-full grid-cols-[5fr_7fr] border border-volt-line bg-white",
          `volt-hover:group-focus-within:border-b-transparent volt-hover:group-hover:border-b-transparent`,
        )}
      >
        <div className="relative overflow-hidden border-r border-volt-line">
          <Photo coverUrl={props.coverUrl} soldOut={props.soldOut} className="aspect-auto h-full min-h-32" />
          <EyeOverlay props={props} />
        </div>
        <div className="relative flex min-w-0 flex-col justify-center p-3">
          <CategoryName props={props} className="mb-1" />
          <h3 className={cn("mb-1 text-lg leading-tight font-medium text-volt-ink @volt-lg/shop:text-xl", VOLT_HEAD)}>
            <CardLink props={props} />
          </h3>
          <VoltPrice price={props.price} sale={props.sale} currency={props.currency} className="justify-start text-base" />
          <VoltBadge props={props} className="top-2 right-2 size-10 text-[10px] @volt-md/shop:top-2 @volt-md/shop:right-2 @volt-md/shop:size-10 @volt-md/shop:text-[10px]" />
        </div>
      </div>
      <ActionsPanel props={props} />
    </article>
  )
}

/** A thumbnail beside the details: the sidebar's "Featured products". */
export function VoltSideCard(props: ProductCardProps) {
  return (
    <article className={cn("group relative flex items-center gap-4", CARD_FOCUS)}>
      <Photo coverUrl={props.coverUrl} soldOut={props.soldOut} className="aspect-square size-[84px] shrink-0 rounded-[10px]" />
      <div className="flex min-w-0 flex-col">
        <h3 className={cn("text-base leading-tight font-medium text-volt-ink", VOLT_HEAD)}>
          <CardLink props={props} />
        </h3>
        <VoltPrice price={props.price} sale={props.sale} currency={props.currency} className="justify-start text-sm" />
      </div>
    </article>
  )
}
