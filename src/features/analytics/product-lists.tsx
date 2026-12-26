"use client"

import { ImageIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import Link from "next/link"
import { useState } from "react"
import { cn } from "cn"
import { Card, CardTitle } from "@/components/ui/card"
import type { AnalyticsData, Open } from "./use-analytics"

type Products = Open<AnalyticsData["products"]>
type Row = Products["topByRevenue"][number]
type Stock = NonNullable<AnalyticsData["stock"]>

function Thumb({ url }: { url: string | null }) {
  return (
    <span className="size-9 shrink-0 overflow-hidden rounded-md bg-muted">
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- Convex storage URL
        <img src={url} alt="" className="size-full object-cover" />
      ) : (
        <span className="flex size-full items-center justify-center text-muted-foreground">
          <ImageIcon className="size-4" aria-hidden />
        </span>
      )}
    </span>
  )
}

/** Best sellers by revenue or by pieces; each row opens the product's sales in this period. */
export function BestSellers({ products, money, range }: { products: Products; money: (minor: number) => string; range: { from: string; to: string } }) {
  const t = useTranslations("Analytics.best")
  const [by, setBy] = useState<"revenue" | "pieces">("revenue")
  const rows = by === "revenue" ? products.topByRevenue : products.topByPieces
  if (rows.length === 0) return null
  return (
    <Card className="gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle>{t("title")}</CardTitle>
        <div role="group" aria-label={t("title")} className="inline-flex rounded-lg bg-muted p-0.5">
          {(["revenue", "pieces"] as const).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={by === key}
              onClick={() => setBy(key)}
              className={cn("focus-ring min-h-9 rounded-md px-3 text-xs font-medium", by === key ? "bg-card ring-1 ring-border" : "text-muted-foreground")}
            >
              {key === "revenue" ? t("byRevenue") : t("byPieces")}
            </button>
          ))}
        </div>
      </div>
      <Ranked rows={rows} by={by} money={money} range={range} />
    </Card>
  )
}

/** The slowest sellers of the period (only once the shop sold more than a handful of products). */
export function LeastSold({ products, money, range }: { products: Products; money: (minor: number) => string; range: { from: string; to: string } }) {
  const t = useTranslations("Analytics.least")
  if (products.leastSold.length === 0) return null
  return (
    <Card className="gap-4">
      <CardTitle>{t("title")}</CardTitle>
      <Ranked rows={products.leastSold} by="pieces" money={money} range={range} />
    </Card>
  )
}

function Ranked({ rows, by, money, range }: { rows: readonly Row[]; by: "revenue" | "pieces"; money: (minor: number) => string; range: { from: string; to: string } }) {
  const t = useTranslations("Analytics.best")
  return (
    <ol className="flex flex-col divide-y">
      {rows.map((p, i) => (
        <li key={p.productId}>
          <Link
            href={`/dashboard/sales?product=${p.productId}&from=${range.from}&to=${range.to}`}
            aria-label={t("open", { name: p.name })}
            className="focus-ring flex min-h-12 items-center gap-3 py-2 hover:bg-muted/50"
          >
            <span className="w-4 shrink-0 text-xs text-muted-foreground tabular-nums">{i + 1}</span>
            <Thumb url={p.photoUrl} />
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{p.name}</span>
            <span className="shrink-0 text-right text-sm tabular-nums">
              <span className="block font-semibold">{by === "revenue" ? money(p.revenue) : t("pieces", { count: p.items })}</span>
              <span className="block text-xs text-muted-foreground">{by === "revenue" ? t("pieces", { count: p.items }) : money(p.revenue)}</span>
            </span>
          </Link>
        </li>
      ))}
    </ol>
  )
}

/** In stock with no sale in the period (and, for owners and Managers, what the stock cost). */
export function UnsoldStock({ stock, money, canEdit }: { stock: Stock; money: (minor: number) => string; canEdit: boolean }) {
  const t = useTranslations("Analytics.unsold")
  if (stock.unsold.length === 0 && stock.value === null) return null
  return (
    <Card className="gap-4">
      <div className="flex flex-col gap-0.5">
        <CardTitle>{t("title")}</CardTitle>
        <p className="text-xs text-muted-foreground">{t("hint")}</p>
      </div>
      {stock.value ? (
        <div className="flex flex-col gap-0.5 rounded-lg bg-muted/60 p-3">
          <span className="text-xs text-muted-foreground">{t("value")}</span>
          <span className="font-heading text-xl font-bold tabular-nums">{money(stock.value.amount)}</span>
          {stock.value.unknown > 0 ? <span className="text-xs text-muted-foreground">{t("valueUnknown", { count: stock.value.unknown })}</span> : null}
        </div>
      ) : null}
      {stock.unsold.length > 0 ? (
        <ol className="flex flex-col divide-y">
          {stock.unsold.map((p) => (
            <li key={p.productId}>
              <StockRow href={canEdit ? `/dashboard/products/${p.productId}` : null}>
                <Thumb url={p.photoUrl} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium">{p.name}</span>
                  {p.code ? <span className="truncate text-xs text-muted-foreground">{p.code}</span> : null}
                </span>
                <span className="shrink-0 text-sm tabular-nums">{t("inStock", { count: p.pieces })}</span>
              </StockRow>
            </li>
          ))}
        </ol>
      ) : null}
      {stock.unsoldCount > stock.unsold.length ? (
        <p className="text-xs text-muted-foreground">{t("more", { count: stock.unsoldCount - stock.unsold.length })}</p>
      ) : null}
    </Card>
  )
}

function StockRow({ href, children }: { href: string | null; children: React.ReactNode }) {
  const className = "flex min-h-12 items-center gap-3 py-2"
  return href ? (
    <Link href={href} className={cn(className, "focus-ring hover:bg-muted/50")}>
      {children}
    </Link>
  ) : (
    <div className={className}>{children}</div>
  )
}
