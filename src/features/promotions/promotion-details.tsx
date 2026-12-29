"use client"

import { useQuery } from "convex/react"
import { useFormatter, useLocale, useTranslations } from "next-intl"
import { api } from "../../../convex/_generated/api"
import type { Id } from "../../../convex/_generated/dataModel"
import { bundleStatusAt } from "../../../convex/lib/bundles/rules"
import { formatMoney, type Currency } from "../../../convex/lib/money"
import { saleStatusAt } from "../../../convex/lib/sales/active"
import { DetailItem, DetailList } from "@/components/data-table/detail-list"
import { StatusTag } from "@/components/data-table/status-tag"
import { LoadingState } from "@/components/states/states"
import { useNow } from "@/features/shop-looks/editor/schedule-fields"
import { useSaleLabels } from "@/features/sales/use-sale-labels"
import { PromotionMenu } from "./promotion-menu"

type Line = {
  _id: string
  name: string
  coverUrl: string | null
  price: number
  newPrice: number | null
  pieces: number | null
  status: "available" | "runningLow" | "soldOut" | "noCount"
}

/** The products of an offer or a bundle: photo, name, normal price, new price, stock. */
function ProductLines({ lines, currency, bundle }: { lines: Line[]; currency: Currency; bundle: boolean }) {
  const t = useTranslations("Promotions.details")
  const ts = useTranslations("Stock")
  const locale = useLocale()
  const money = (minor: number) => formatMoney(minor, currency, locale)
  if (lines.length === 0) return <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">{t("noProducts")}</p>
  return (
    <ul className="flex flex-col divide-y rounded-xl border bg-card">
      {lines.map((line) => (
        <li key={line._id} className="flex items-start gap-3 p-3">
          <div className="size-14 shrink-0 overflow-hidden rounded-sm bg-muted">
            {line.coverUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- Convex storage URL
              <img src={line.coverUrl} alt="" className="size-full object-contain" />
            ) : null}
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <p className="truncate text-sm font-semibold">{line.name}</p>
            <p className="flex flex-wrap items-baseline gap-x-2 text-sm tabular-nums">
              {line.newPrice !== null ? (
                <>
                  <span className="sr-only">{bundle ? t("currentPrice") : t("newPrice")}</span>
                  <span className="font-semibold">{money(line.newPrice)}</span>
                  <span className="sr-only">{t("normalPrice")}</span>
                  <span className="text-xs text-muted-foreground line-through">{money(line.price)}</span>
                </>
              ) : (
                <>
                  <span className="sr-only">{t("normalPrice")}</span>
                  <span>{money(line.price)}</span>
                </>
              )}
            </p>
            <p className="text-xs text-muted-foreground">
              {line.pieces === null ? ts("status.noCount") : `${t("stock", { count: line.pieces })} · ${ts(`status.${line.status}`)}`}
            </p>
          </div>
        </li>
      ))}
    </ul>
  )
}

function Header({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-col gap-4">{children}</div>
}

/** An offer in the side panel: name, status, dates, discount, notes, actions and its products. */
export function OfferDetails({ id, onClose }: { id: string; onClose: () => void }) {
  const t = useTranslations("Sales")
  const td = useTranslations("Promotions.details")
  const data = useQuery(api.sales.listMine, {})
  const details = useQuery(api.sales.details, { saleId: id as Id<"sales"> })
  const now = useNow()
  const labels = useSaleLabels(data?.currency ?? "USD")
  if (data === undefined) return <LoadingState />
  const sale = data.sales.find((s) => s._id === id)
  if (!sale) return <p className="text-sm text-muted-foreground">{td("notFound")}</p>
  const status = saleStatusAt(sale, now)
  const paused = sale.paused || sale.adminPause !== null
  return (
    <Header>
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="text-lg font-bold break-words">{sale.name}</h3>
          <div>
            <StatusTag kind="sale" status={status} />
          </div>
        </div>
        <PromotionMenu item={{ kind: "offer", id, name: sale.name, status, paused, locked: !data.entitled }} onDeleted={onClose} />
      </div>
      <DetailList>
        <DetailItem label={td("discount")}>{labels.discount(sale.discount)}</DetailItem>
        <DetailItem label={td("dates")}>{labels.dates(sale.startsAt, sale.endsAt)}</DetailItem>
      </DetailList>
      {sale.adminPause ? <p role="note" className="text-sm text-destructive">{t("adminPaused", { reason: sale.adminPause.reason })}</p> : null}
      {sale.overlaps > 0 && status !== "ended" ? <p className="text-sm text-muted-foreground">{t("overlapRow", { count: sale.overlaps })}</p> : null}
      <section className="flex flex-col gap-2" aria-labelledby="promo-products">
        <h4 id="promo-products" className="text-sm font-semibold">{td("products", { count: details?.products.length ?? sale.products })}</h4>
        {details === undefined ? <LoadingState /> : <ProductLines lines={details.products} currency={data.currency} bundle={false} />}
      </section>
    </Header>
  )
}

/** A bundle in the side panel: terms, dates, warnings, actions and the products it can take. */
export function BundleDetails({ id, onClose }: { id: string; onClose: () => void }) {
  const t = useTranslations("Bundles")
  const td = useTranslations("Promotions.details")
  const locale = useLocale()
  const format = useFormatter()
  const data = useQuery(api.bundles.listMine, {})
  const details = useQuery(api.bundles.details, { bundleId: id as Id<"bundles"> })
  const now = useNow()
  if (data === undefined) return <LoadingState />
  const b = data.bundles.find((x) => x._id === id)
  if (!b) return <p className="text-sm text-muted-foreground">{td("notFound")}</p>
  const status = bundleStatusAt(b, now)
  const paused = b.paused || b.adminPause !== null
  const when = (ms: number) => format.dateTime(new Date(ms), { dateStyle: "medium", timeStyle: "short" })
  return (
    <Header>
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="text-lg font-bold break-words">{b.name}</h3>
          <div>
            <StatusTag kind="sale" status={status} />
          </div>
        </div>
        <PromotionMenu item={{ kind: "bundle", id, name: b.name, status, paused, locked: !data.entitled }} onDeleted={onClose} />
      </div>
      <DetailList>
        <DetailItem label={td("bundlePrice")}>{t("terms", { count: b.quantity, price: formatMoney(b.price, data.currency, locale) })}</DetailItem>
        <DetailItem label={td("dates")}>{b.endsAt === null ? `${when(b.startsAt)} · ${t("noEnd")}` : `${when(b.startsAt)} → ${when(b.endsAt)}`}</DetailItem>
      </DetailList>
      {b.adminPause ? <p role="note" className="text-sm text-destructive">{t("adminPaused", { reason: b.adminPause.reason })}</p> : null}
      {b.warning && status !== "ended" ? <p className="text-sm text-tag-warning-foreground">{t("notLower", { count: b.quantity })}</p> : null}
      {b.products < b.quantity && status !== "ended" ? <p className="text-sm text-tag-warning-foreground">{t("notEnough", { count: b.quantity })}</p> : null}
      <section className="flex flex-col gap-2" aria-labelledby="promo-products">
        <h4 id="promo-products" className="text-sm font-semibold">{td("products", { count: details?.products.length ?? b.products })}</h4>
        {details === undefined ? <LoadingState /> : <ProductLines lines={details.products} currency={data.currency} bundle />}
      </section>
    </Header>
  )
}
