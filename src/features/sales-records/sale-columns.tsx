"use client"

import type { FunctionReturnType } from "convex/server"
import { ImageIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { cn } from "cn"
import type { api } from "../../../convex/_generated/api"
import type { Currency } from "../../../convex/lib/money"
import { StatusTag } from "@/components/data-table/status-tag"
import type { Column } from "@/components/data-table/types"
import { useRecordLabels } from "./use-record-labels"
import { useColorLabel } from "@/lib/use-color-label"

type ListResult = FunctionReturnType<typeof api.salesRecords.listMine>
export type SaleRecordRow = ListResult["rows"][number]

/**
 * The Sales page columns (the shared `DataTable`), kept to five: product
 * (size and colour under the name), date, quantity, total, status. Source,
 * recorded by and customer live in the expanded row (`SaleRowDetail`).
 */
export function useSaleColumns({ currency, timeZone }: { currency: Currency; timeZone: string }): Column<SaleRecordRow>[] {
  const t = useTranslations("SalesRecords")
  const colorName = useColorLabel()
  const labels = useRecordLabels(currency, timeZone)
  return [
    {
      id: "product",
      header: t("details.product"),
      className: "max-w-72",
      mobile: "title",
      cell: (r) => {
        const options = [r.size, r.color ? colorName(r.color) : ""].filter(Boolean).join(" · ")
        return (
          <span className="flex min-w-0 items-center gap-3">
            <span className="size-10 shrink-0 overflow-hidden rounded-sm bg-muted">
              {r.photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- Convex storage URL
                <img src={r.photoUrl} alt="" className="size-full object-cover" />
              ) : (
                <span className="flex size-full items-center justify-center text-muted-foreground">
                  <ImageIcon className="size-4" aria-hidden />
                </span>
              )}
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="truncate">{r.productName}</span>
              {options ? <span className="truncate text-xs font-normal text-muted-foreground">{options}</span> : null}
            </span>
          </span>
        )
      },
    },
    {
      id: "date",
      header: t("details.soldAt"),
      sortable: true,
      className: "whitespace-nowrap tabular-nums",
      muted: true,
      mobile: "meta",
      cell: (r) => labels.dateTime(r.soldAt),
    },
    {
      id: "quantity",
      header: t("details.quantity"),
      align: "end",
      className: "tabular-nums",
      mobile: "subtitle",
      cell: (r) => t("row.quantity", { count: r.quantity }),
    },
    {
      id: "total",
      header: t("details.total"),
      align: "end",
      className: "whitespace-nowrap tabular-nums",
      mobile: "subtitle",
      cell: (r) => (
        <span className={cn("font-semibold", r.status === "reversed" && "text-muted-foreground line-through")}>
          {labels.money(r.total)}
          {r.refundedQuantity > 0 && r.status === "recorded" ? (
            <span className="block text-xs font-normal text-muted-foreground">{t("row.returned", { count: r.refundedQuantity })}</span>
          ) : null}
        </span>
      ),
    },
    { id: "status", header: t("details.status"), mobile: "trailing", cell: (r) => <StatusTag kind="salesRecord" status={r.status} /> },
  ]
}
