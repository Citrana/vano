"use client"

import { useQuery } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { ReceiptTextIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import Link from "next/link"
import { useMemo, useState } from "react"
import { api } from "../../../convex/_generated/api"
import type { Currency } from "../../../convex/lib/money"
import type { RecordStatus, SaleSource } from "../../../convex/lib/salesRecords/validators"
import { shopTimeZone } from "../../../convex/lib/timeZone"
import { DataTable, TableBoundary } from "@/components/data-table/data-table"
import { DetailsDrawer } from "@/components/data-table/details-drawer"
import { filterDefs } from "@/components/data-table/filters"
import { TablePagination } from "@/components/data-table/table-pagination"
import { TableToolbar } from "@/components/data-table/table-toolbar"
import { useLocalPages } from "@/components/data-table/use-table-pages"
import { useTableState, type TableState } from "@/components/data-table/use-table-state"
import { PlanLockCard } from "@/features/billing/plan-lock-card"
import { PageTitle } from "@/components/shell/page-title"
import { buttonVariants } from "@/components/ui/button"
import { LoadingState } from "@/components/states/states"
import { SaleDetails } from "./sale-details"
import { useSaleColumns } from "./sale-columns"
import { activePeriod, periodRange, type Period } from "./period"
import { SaleRowDetail } from "./sale-row-detail"
import { SalesSummary } from "./sales-summary"
import { useHistoryNow } from "./use-history-now"
import { SALES_SPEC } from "./table-spec"

type ListResult = FunctionReturnType<typeof api.salesRecords.listMine>
type Unlocked = ListResult

/**
 * The seller's Sales page (CLAUDE.md "Sales tracking"): the shared list
 * (search, Filters with chips, numbered pages, date sort, details drawer;
 * everything in the address), with the totals of the filtered list above
 * it. Days are in the shop's time zone. On every plan, inside the plan's
 * history window (older sales are kept; a card says so). Trends, best
 * sellers and profit are on the Analytics page, linked from the title.
 */
export function SalesPage() {
  const shop = useQuery(api.shops.myShop, {})
  const table = useTableState(SALES_SPEC)
  if (shop === undefined) return <LoadingState />
  if (shop === null) return null
  return <SalesList currency={shop.currency} timeZone={shopTimeZone(shop)} table={table} />
}

function SalesList({ timeZone, table }: { currency: Currency; timeZone: string; table: TableState }) {
  const t = useTranslations("SalesRecords")
  const now = useHistoryNow()
  const { filters } = table
  // Totals are per currency; null = the shop's current one.
  const [picked, setPicked] = useState<Currency | null>(null)
  const data = useQuery(api.salesRecords.listMine, {
    now,
    currency: picked ?? undefined,
    from: filters.from || undefined,
    to: filters.to || undefined,
    source: (filters.source || undefined) as SaleSource | undefined,
    status: (filters.status || undefined) as RecordStatus | undefined,
    productId: filters.product || undefined,
    search: table.search || undefined,
    order: table.order,
  })
  // Keep the last result on screen while a new filter loads (no flash).
  const [last, setLast] = useState<ListResult | undefined>(data)
  if (data !== undefined && data !== last) setLast(data)
  const shown = data ?? last
  const unlocked = shown

  const filterList = useMemo(
    () =>
      filterDefs(SALES_SPEC, {
        from: { label: t("filters.range"), timeZone },
        source: { label: t("filters.source"), allLabel: t("filters.allSources"), optionLabel: (s) => t(`sources.${s as SaleSource}`) },
        status: { label: t("filters.status"), allLabel: t("filters.allStatuses"), optionLabel: (s) => t(`status.${s as RecordStatus}`) },
        product: {
          label: t("filters.product"),
          allLabel: t("filters.allProducts"),
          options: (unlocked?.products ?? []).map((p) => ({ value: p.id, label: p.name })),
        },
      }),
    [t, timeZone, unlocked?.products],
  )

  if (shown === undefined) return <LoadingState />

  const choosePeriod = (p: Period) => table.setFilters(periodRange(p, now, timeZone))
  return (
    <div className="flex flex-col gap-5">
      <PageTitle
        title={t("title")}
        action={
          <Link href="/dashboard/analytics" className={buttonVariants({ variant: "outline" })}>
            {t("seeAnalytics")}
          </Link>
        }
      />
      <SalesSummary
        totals={shown.totals}
        currency={shown.currency}
        currencies={shown.currencies}
        onCurrency={setPicked}
        timeZone={timeZone}
        period={activePeriod(filters, now, timeZone)}
        onPeriod={choosePeriod}
      />
      <TableToolbar
        table={table}
        filters={filterList}
        search={{
          label: t("filters.search"),
          placeholder: shown.canSeeCustomers ? t("filters.searchPlaceholder") : t("filters.searchPlaceholderProduct"),
        }}
      />
      {shown.hiddenOlder && shown.historyMonths !== null ? (
        <PlanLockCard
          feature="salesInsights"
          title={() => t("history.olderTitle", { count: shown.historyMonths ?? 0 })}
          body={t("history.olderBody", { count: shown.historyMonths ?? 0 })}
          action={(plan) => t("lock.action", { plan })}
        />
      ) : null}
      {shown.truncated ? <p className="text-xs text-muted-foreground">{t("truncated", { count: shown.rows.length })}</p> : null}
      <TableBoundary>
        <SalesTable data={shown} loading={data === undefined} table={table} />
      </TableBoundary>

      <DetailsDrawer openId={table.open} onClose={table.closeRow} title={t("details.title")}>
        {(id) => <SaleDetails recordId={id} />}
      </DetailsDrawer>
    </div>
  )
}

function SalesTable({ data, loading, table }: { data: Unlocked; loading: boolean; table: TableState }) {
  const t = useTranslations("SalesRecords")
  const columns = useSaleColumns({ currency: data.currency, timeZone: data.timeZone })
  const pages = useLocalPages(loading ? undefined : data.rows, table)
  return (
    <DataTable
      label={t("title")}
      columns={columns}
      rows={pages.rows}
      getRowId={(r) => r._id}
      loading={pages.loading}
      skeletonRows={table.size}
      empty={{
        icon: <ReceiptTextIcon />,
        title: table.filtered ? t("emptyFilter") : t("emptyTitle"),
        body: table.filtered ? undefined : t("emptyBody"),
      }}
      onClearFilters={table.filtered ? table.clearFilters : undefined}
      onRowOpen={(r) => table.openRow(r._id)}
      calm
      renderExpanded={(r) => (
        <SaleRowDetail row={r} canSeeWho={data.canSeeWho} canSeeCustomers={data.canSeeCustomers} onOpenDetails={() => table.openRow(r._id)} />
      )}
      activeRowId={table.open}
      sort={{ columnId: "date", order: table.order, onChange: table.setOrder }}
      footer={<TablePagination pages={pages} page={table.page} size={table.size} onPage={table.setPage} onSize={table.setSize} />}
    />
  )
}
