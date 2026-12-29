"use client"

import type { FunctionReturnType } from "convex/server"
import { ImageIcon } from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
import { cn } from "cn"
import type { api } from "../../../convex/_generated/api"
import { leftPercent, type StockStatus } from "../../../convex/lib/stockPage"
import { StatusTag } from "@/components/data-table/status-tag"
import type { Column } from "@/components/data-table/types"

export type StockRow = FunctionReturnType<typeof api.stock.overview>["rows"][number]

/** The thin bar under "11 left of 24": one hue, amber while running low, empty when sold out. */
export function LeftBar({ left, total, status }: { left: number; total: number; status: StockStatus }) {
  return (
    <span aria-hidden className="block h-1 w-full max-w-28 overflow-hidden rounded-full bg-muted">
      <span
        className={cn("block h-full rounded-full", status === "runningLow" ? "bg-tag-warning-foreground" : "bg-chart")}
        style={{ width: `${leftPercent(left, total)}%` }}
      />
    </span>
  )
}

/** "11 left of 24" with the bar; "—" for a product with no count yet. */
export function LeftCell({ row, align = "end" }: { row: StockRow; align?: "start" | "end" }) {
  const t = useTranslations("Stock")
  if (row.left === null || row.leftOf === null) return <span className="text-muted-foreground">—</span>
  return (
    <span className={cn("flex flex-col gap-1", align === "end" ? "items-end" : "items-start")}>
      <span className="font-semibold whitespace-nowrap tabular-nums">{t("leftOf", { left: row.left, total: row.leftOf })}</span>
      <LeftBar left={row.left} total={row.leftOf} status={row.status} />
    </span>
  )
}

/** "8 months" / "1 year" / "12 days": the age in the largest whole unit. */
export function inShopLabel(label: (unit: "day" | "month" | "year", count: number) => string, days: number): string {
  if (days >= 365) return label("year", Math.floor(days / 365))
  if (days >= 30) return label("month", Math.floor(days / 30))
  return label("day", days)
}

/** The Stock page columns (the shared `DataTable`): product, status, left, sold, last sold. */
export function useStockColumns(now: number, notSelling = false): Column<StockRow>[] {
  const t = useTranslations("Stock")
  const format = useFormatter()
  return [
    {
      id: "product",
      header: t("columns.product"),
      className: "max-w-72",
      mobile: "title",
      cell: (r) => (
        <span className="flex min-w-0 items-center gap-3">
          <span className="size-10 shrink-0 overflow-hidden rounded-sm bg-muted">
            {r.coverUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- Convex storage URL
              <img src={r.coverUrl} alt="" className="size-full object-cover" />
            ) : (
              <span className="flex size-full items-center justify-center text-muted-foreground">
                <ImageIcon className="size-4" aria-hidden />
              </span>
            )}
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="truncate">{r.name}</span>
            {r.code ? <span className="truncate text-xs font-normal text-muted-foreground">{r.code}</span> : null}
          </span>
        </span>
      ),
    },
    { id: "status", header: t("columns.status"), mobile: "trailing", cell: (r) => <StatusTag kind="stock" status={r.status} /> },
    { id: "left", header: t("columns.left"), align: "end", mobile: "subtitle", cell: (r) => <LeftCell row={r} /> },
    {
      id: "sold",
      header: t("columns.sold"),
      align: "end",
      className: "tabular-nums",
      hideBelow: "lg",
      cell: (r) => r.sold,
    },
    {
      id: "lastSold",
      header: t("columns.lastSold"),
      align: "end",
      className: "whitespace-nowrap",
      muted: true,
      mobile: notSelling ? undefined : "meta",
      cell: (r) => (r.lastSoldAt === null ? t("never") : format.relativeTime(r.lastSoldAt, now)),
    },
    ...(notSelling
      ? [
          {
            id: "inShop",
            header: t("columns.inShop"),
            align: "end" as const,
            className: "whitespace-nowrap",
            mobile: "meta" as const,
            cell: (r: StockRow) => inShopLabel((unit, count) => t("inShopFor", { unit, count }), r.inShopDays),
          },
        ]
      : []),
  ]
}
