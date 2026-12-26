"use client"

import type { FunctionReturnType } from "convex/server"
import { ImageIcon } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { cn } from "cn"
import type { api } from "../../../convex/_generated/api"
import { formatMoney, type Currency } from "../../../convex/lib/money"
import { StatusTag } from "@/components/data-table/status-tag"
import type { Column } from "@/components/data-table/types"
import { productStatus } from "./table-spec"

export type ProductListRow = FunctionReturnType<typeof api.products.listMine>[number]

/** A small product photo (or a placeholder) for the list and the panel. */
export function ProductThumb({ url, className, dim = false }: { url: string | null; className?: string; dim?: boolean }) {
  return (
    <span className={cn("flex shrink-0 items-center justify-center overflow-hidden rounded-sm bg-muted", className ?? "size-10")}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- Convex storage URL
        <img src={url} alt="" className={cn("size-full object-cover", dim && "grayscale")} />
      ) : (
        <ImageIcon className="size-4 text-muted-foreground" aria-hidden />
      )}
    </span>
  )
}

/**
 * The Products list columns (the shared `DataTable`): photo + name, category,
 * price, status. Everything else is in the details panel.
 */
export function useProductColumns(currency: Currency): Column<ProductListRow>[] {
  const t = useTranslations("Dashboard")
  const tc = useTranslations("Categories")
  const locale = useLocale()
  return [
    {
      id: "name",
      header: t("columns.product"),
      className: "max-w-72",
      mobile: "title",
      cell: (p) => (
        <span className="flex min-w-0 items-center gap-3">
          <ProductThumb url={p.coverUrl} dim={p.soldOut} />
          <span className="flex min-w-0 flex-col">
            <span className="truncate">{p.name}</span>
            {p.code ? <span className="truncate text-xs font-normal text-muted-foreground">{p.code}</span> : null}
          </span>
        </span>
      ),
    },
    { id: "category", header: t("columns.category"), muted: true, hideBelow: "lg", className: "max-w-48", cell: (p) => tc(p.category) },
    {
      id: "price",
      header: t("columns.price"),
      align: "end",
      className: "whitespace-nowrap tabular-nums font-semibold",
      mobile: "subtitle",
      cell: (p) => formatMoney(p.price, currency, locale),
    },
    {
      id: "status",
      header: t("columns.status"),
      mobile: "trailing",
      className: "whitespace-nowrap",
      cell: (p) => <StatusTag kind="product" status={productStatus(p)} />,
    },
  ]
}
