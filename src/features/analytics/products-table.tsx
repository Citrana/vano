"use client"

import { DownloadIcon, SearchIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useRouter } from "next/navigation"
import { useMemo, useState } from "react"
import { minorToInput, type Currency } from "../../../convex/lib/money"
import { DataTable } from "@/components/data-table/data-table"
import { TablePagination } from "@/components/data-table/table-pagination"
import type { Column } from "@/components/data-table/types"
import { useLocalPages } from "@/components/data-table/use-table-pages"
import { Button } from "@/components/ui/button"
import { Card, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { downloadText, toCsv } from "./csv"
import { searchProducts, SORTS, sortProducts, type ProductRow, type ProductSort } from "./products-sort"
import type { AnalyticsData, Open } from "./use-analytics"

type Row = ProductRow
/**
 * Products sold in the period: search, sort, numbered pages and the CSV
 * (Pro, same numbers as the table; no customer data). Cost and margin
 * columns exist only for people who may see cost prices (the server sends
 * `null` to everyone else). Each row opens that product's sales.
 */
export function ProductsTable({
  products,
  money,
  currency,
  range,
  shopSlug,
}: {
  products: Open<AnalyticsData["products"]>
  money: (minor: number) => string
  currency: Currency
  range: { from: string; to: string }
  shopSlug: string
}) {
  const t = useTranslations("Analytics.products")
  const router = useRouter()
  const [query, setQuery] = useState("")
  const [by, setBy] = useState<ProductSort>("items")
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(10)
  const withCost = products.rows.some((r) => r.cost !== null)
  const shown = useMemo(() => sortProducts(searchProducts(products.rows, query), by), [products.rows, query, by])
  const pages = useLocalPages(shown, { page, size, setPage })

  if (products.rows.length === 0) return null

  const columns: Column<Row>[] = [
    { id: "name", header: t("product"), cell: (r) => <span className="font-medium">{r.name}</span>, mobile: "title", className: "max-w-56" },
    { id: "items", header: t("items"), cell: (r) => r.items.toLocaleString(), align: "end", mobile: "meta" },
    { id: "revenue", header: t("revenue"), cell: (r) => money(r.revenue), align: "end", mobile: "trailing" },
    ...(withCost
      ? ([
          { id: "cost", header: t("cost"), cell: (r) => (r.cost === null ? "—" : money(r.cost)), align: "end", hideBelow: "lg" },
          { id: "margin", header: t("margin"), cell: (r) => (r.margin === null ? "—" : money(r.margin)), align: "end", mobile: "subtitle" },
        ] satisfies Column<Row>[])
      : []),
  ]

  function download() {
    const headers = [t("product"), t("items"), `${t("revenue")} (${currency})`, ...(withCost ? [`${t("cost")} (${currency})`, `${t("margin")} (${currency})`] : [])]
    const lines = sortProducts(products.rows, by).map((r) => [
      r.name,
      r.items,
      minorToInput(r.revenue),
      ...(withCost ? [r.cost === null ? "" : minorToInput(r.cost), r.margin === null ? "" : minorToInput(r.margin)] : []),
    ])
    downloadText(toCsv(headers, lines), `${shopSlug}-${t("csvName")}-${range.from}_${range.to}.csv`)
  }

  return (
    <Card className="gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle>{t("title")}</CardTitle>
        <Button variant="outline" onClick={download}>
          <DownloadIcon />
          {t("download")}
        </Button>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setPage(1)
            }}
            aria-label={t("search")}
            placeholder={t("search")}
            className="pl-9"
          />
        </div>
        <label className="flex items-center gap-2 text-sm text-muted-foreground sm:w-56">
          <span className="shrink-0">{t("sort")}</span>
          <NativeSelect value={by} onChange={(e) => setBy(e.target.value as ProductSort)}>
            {SORTS.filter((s) => s !== "margin" || withCost).map((s) => (
              <option key={s} value={s}>
                {t(`sort${s === "items" ? "Items" : s === "revenue" ? "Revenue" : s === "margin" ? "Margin" : "Name"}`)}
              </option>
            ))}
          </NativeSelect>
        </label>
      </div>
      <DataTable
        calm
        label={t("title")}
        columns={columns}
        rows={pages.rows}
        getRowId={(r) => r.productId}
        loading={false}
        empty={{ title: t("noMatch") }}
        onClearFilters={query ? () => setQuery("") : undefined}
        onRowOpen={(r) => router.push(`/dashboard/sales?product=${r.productId}&from=${range.from}&to=${range.to}`)}
        stickyHeader={false}
        footer={
          shown.length > size ? (
            <TablePagination
              pages={pages}
              page={page}
              size={size}
              sizes={[10, 20, 50]}
              onPage={setPage}
              onSize={(s) => {
                setSize(s)
                setPage(1)
              }}
            />
          ) : undefined
        }
      />
    </Card>
  )
}
