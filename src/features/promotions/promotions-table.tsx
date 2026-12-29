"use client"

import { useTranslations } from "next-intl"
import { useMemo, type ReactNode } from "react"
import { DataTable, TableBoundary } from "@/components/data-table/data-table"
import { DetailsDrawer } from "@/components/data-table/details-drawer"
import { filterDefs } from "@/components/data-table/filters"
import { StatusTag } from "@/components/data-table/status-tag"
import { TablePagination } from "@/components/data-table/table-pagination"
import { TableToolbar } from "@/components/data-table/table-toolbar"
import type { Column } from "@/components/data-table/types"
import { useLocalPages } from "@/components/data-table/use-table-pages"
import { useTableState } from "@/components/data-table/use-table-state"
import { Button } from "@/components/ui/button"
import type { SaleStatus } from "../../../convex/lib/sales/active"
import { PromotionMenu, type PromotionRef } from "./promotion-menu"
import { matchesPromotion, PROMOTIONS_SPEC, type PromotionListRow } from "./table-spec"

/**
 * The Offers and Bundles list: the shared `DataTable` with a name search, a
 * status filter, numbered pages, a visible "View details" button and the ⋯
 * menu on each row, and the side panel (`?open=`). One component for both, so
 * they look and behave the same.
 */
export function PromotionsTable({
  kind,
  rows,
  locked,
  termsHeader,
  label,
  emptyIcon,
  drawerTitle,
  details,
}: {
  kind: PromotionRef["kind"]
  rows: PromotionListRow[]
  locked: boolean
  termsHeader: string
  label: string
  emptyIcon: ReactNode
  drawerTitle: string
  details: (id: string, close: () => void) => ReactNode
}) {
  const t = useTranslations("Promotions")
  const ts = useTranslations("Sales")
  const table = useTableState(PROMOTIONS_SPEC)

  const filters = useMemo(
    () => filterDefs(PROMOTIONS_SPEC, { status: { label: t("statusFilter"), allLabel: t("allStatuses"), optionLabel: (s) => ts(`status.${s as SaleStatus}`) } }),
    [t, ts],
  )
  const shown = useMemo(
    () => rows.filter((r) => matchesPromotion(r, { search: table.search, status: table.filters.status ?? "" })),
    [rows, table.search, table.filters.status],
  )
  const pages = useLocalPages(shown, table)

  const ref = (r: PromotionListRow): PromotionRef => ({ kind, id: r.id, name: r.name, status: r.status, paused: r.paused, locked })
  const columns: Column<PromotionListRow>[] = [
    { id: "name", header: t("columns.name"), className: "max-w-72", mobile: "title", cell: (r) => <span className="truncate">{r.name}</span> },
    { id: "terms", header: termsHeader, className: "whitespace-nowrap tabular-nums", mobile: "subtitle", cell: (r) => r.terms },
    {
      id: "products",
      header: t("columns.products"),
      align: "end",
      hideBelow: "lg",
      className: "whitespace-nowrap tabular-nums",
      muted: true,
      cell: (r) => ts("productCount", { count: r.products }),
    },
    { id: "dates", header: t("columns.dates"), hideBelow: "xl", muted: true, className: "max-w-72 truncate", mobile: "meta", cell: (r) => r.dates },
    {
      id: "status",
      header: t("columns.status"),
      mobile: "trailing",
      className: "whitespace-nowrap",
      cell: (r) => <StatusTag kind="sale" status={r.status} />,
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      <TableToolbar table={table} filters={filters} inlineFilters search={{ label: t("search"), placeholder: t("search") }} />
      <TableBoundary>
        <DataTable
          label={label}
          columns={columns}
          rows={pages.rows}
          getRowId={(r) => r.id}
          loading={pages.loading}
          skeletonRows={table.size}
          empty={{ icon: emptyIcon, title: t("emptyFilter") }}
          onClearFilters={table.filtered ? table.clearFilters : undefined}
          onRowOpen={(r) => table.openRow(r.id)}
          activeRowId={table.open}
          calm
          rowAction={(r) => (
            <span className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="hidden md:inline-flex"
                aria-label={t("viewDetailsFor", { name: r.name })}
                onClick={() => table.openRow(r.id)}
              >
                {t("viewDetails")}
              </Button>
              <PromotionMenu item={ref(r)} />
            </span>
          )}
          footer={<TablePagination pages={pages} page={table.page} size={table.size} onPage={table.setPage} onSize={table.setSize} sizes={PROMOTIONS_SPEC.pageSizes} />}
        />
      </TableBoundary>
      <DetailsDrawer openId={table.open} onClose={table.closeRow} title={drawerTitle}>
        {(id) => details(id, table.closeRow)}
      </DetailsDrawer>
    </div>
  )
}
