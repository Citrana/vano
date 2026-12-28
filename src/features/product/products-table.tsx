"use client"

import { useQuery } from "convex/react"
import { PackageIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useMemo } from "react"
import { api } from "../../../convex/_generated/api"
import { CATEGORY_GROUPS } from "../../../convex/lib/catalog"
import type { Currency } from "../../../convex/lib/money"
import { DataTable, TableBoundary } from "@/components/data-table/data-table"
import { DetailsDrawer } from "@/components/data-table/details-drawer"
import { filterDefs } from "@/components/data-table/filters"
import { TablePagination } from "@/components/data-table/table-pagination"
import { TableToolbar } from "@/components/data-table/table-toolbar"
import { useLocalPages } from "@/components/data-table/use-table-pages"
import { useTableState } from "@/components/data-table/use-table-state"
import { Button } from "@/components/ui/button"
import { ProductActionsMenu } from "./product-actions"
import { useProductColumns, type ProductListRow } from "./product-columns"
import { ProductDetailsPanel } from "./product-details-panel"
import { matchesProduct, PRODUCTS_SPEC, PRODUCT_STATUSES } from "./table-spec"

/**
 * The Products list (CLAUDE.md "UI", the shared list): search by name or
 * code, category and status filters, numbered pages, and a side panel with
 * everything about a product. Everything is loaded whole, so it runs in
 * the browser; the address keeps filters, page and the open product.
 */
export function ProductsTable({
  products,
  currency,
  stats,
  overLimitMode,
}: {
  products: ProductListRow[]
  currency: Currency
  stats: Map<string, { views: number; whatsappClicks: number }>
  overLimitMode: boolean
}) {
  const t = useTranslations("Dashboard")
  const tc = useTranslations("Categories")
  const table = useTableState(PRODUCTS_SPEC)
  const columns = useProductColumns(currency)
  const hasStats = useQuery(api.users.viewer, {})?.permissions.includes("ownStats.view") ?? false

  const filters = useMemo(
    () =>
      filterDefs(PRODUCTS_SPEC, {
        category: {
          label: t("categoryFilter"),
          allLabel: t("allCategories"),
          options: CATEGORY_GROUPS.flatMap((g) => g.categories.map((c) => ({ value: c, label: tc(c), group: tc(`groups.${g.key}`) }))),
        },
        status: { label: t("statusFilter"), allLabel: t("allStatuses"), optionLabel: (s) => t(`status.${s as (typeof PRODUCT_STATUSES)[number]}`) },
      }),
    [t, tc],
  )

  const rows = useMemo(
    () =>
      products.filter((p) =>
        matchesProduct(p, { search: table.search, category: table.filters.category ?? "", status: table.filters.status ?? "" }),
      ),
    [products, table.search, table.filters.category, table.filters.status],
  )
  const pages = useLocalPages(rows, table)
  const open = products.find((p) => p._id === table.open) ?? null

  return (
    <div className="flex flex-col gap-4">
      <TableToolbar
        table={table}
        filters={filters}
        inlineFilters
        search={{ label: t("search"), placeholder: t("search") }}
      />
      <TableBoundary>
        <DataTable
          label={t("products")}
          columns={columns}
          rows={pages.rows}
          getRowId={(p) => p._id}
          loading={pages.loading}
          skeletonRows={table.size}
          empty={{ icon: <PackageIcon />, title: t("emptyFilter") }}
          onClearFilters={table.filtered ? table.clearFilters : undefined}
          onRowOpen={(p) => table.openRow(p._id)}
          activeRowId={table.open}
          calm
          rowAction={(p) => (
            <span className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="hidden md:inline-flex"
                aria-label={t("viewDetailsFor", { name: p.name })}
                onClick={() => table.openRow(p._id)}
              >
                {t("viewDetails")}
              </Button>
              <span className="hidden md:inline-flex">
                <ProductActionsMenu product={p} />
              </span>
            </span>
          )}
          footer={<TablePagination pages={pages} page={table.page} size={table.size} onPage={table.setPage} onSize={table.setSize} sizes={PRODUCTS_SPEC.pageSizes} />}
        />
      </TableBoundary>
      <DetailsDrawer openId={table.open} onClose={table.closeRow} title={t("details.title")}>
        {() => (
          <ProductDetailsPanel
            row={open}
            currency={currency}
            stats={hasStats && open ? (stats.get(open._id) ?? { views: 0, whatsappClicks: 0 }) : undefined}
            overLimitMode={overLimitMode}
          />
        )}
      </DetailsDrawer>
    </div>
  )
}
