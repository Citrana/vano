"use client"

import { useQuery } from "convex/react"
import { ContactIcon } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useMemo } from "react"
import { api } from "../../../convex/_generated/api"
import { formatMoney, type Currency } from "../../../convex/lib/money"
import { formatWhatsapp } from "../../../convex/lib/phone"
import { DataTable, TableBoundary } from "@/components/data-table/data-table"
import { TablePagination } from "@/components/data-table/table-pagination"
import { TableToolbar } from "@/components/data-table/table-toolbar"
import { useLocalPages } from "@/components/data-table/use-table-pages"
import { useTableState, type TableState } from "@/components/data-table/use-table-state"
import type { Column } from "@/components/data-table/types"
import { PageTitle } from "@/components/shell/page-title"
import { LoadingState } from "@/components/states/states"
import { DetailsDrawer } from "@/components/data-table/details-drawer"
import { CustomerDetails } from "./customer-details"
import { CUSTOMERS_SPEC } from "./table-spec"
import { useState } from "react"
import { CurrencySwitch } from "@/components/stats/currency-switch"
import { Button } from "@/components/ui/button"
import { cn } from "cn"
import { SEGMENTS, daysSince, isInactive, segmentIndex, type Segment } from "../../../convex/lib/salesRecords/customerInsights"
import { useHistoryNow } from "@/features/sales-records/use-history-now"
import { EditCustomerDialog, type PickedCustomer } from "./edit-customer-dialog"

type Data = NonNullable<ReturnType<typeof useQuery<typeof api.customers.list>>>
type Row = Data["customers"][number]

/**
 * The customer list (every plan): people the seller typed when recording
 * sales, with what they spent after returns, filter pills with live counts
 * and a side panel. Personal data: the menu item and the server need
 * `ownCustomers.view`; totals, pills and the panel's insights need
 * `ownCustomers.manage` (owner and Managers).
 */
export function CustomersPage() {
  const t = useTranslations("Customers")
  const table = useTableState(CUSTOMERS_SPEC)
  const [picked, setPicked] = useState<Currency | null>(null)
  const data = useQuery(api.customers.list, { currency: picked ?? undefined })
  if (data === undefined) return <LoadingState />
  return (
    <div className="flex flex-col gap-4">
      <PageTitle title={t("title")} />
      <TableToolbar table={table} filters={[]} search={{ label: t("search"), placeholder: t("search") }} />
      <CurrencySwitch currencies={data.currencies} value={data.currency} onChange={setPicked} />
      {data.truncated ? <p className="text-xs text-muted-foreground">{t("truncated")}</p> : null}
      <TableBoundary>
        <CustomersTable data={data} table={table} />
      </TableBoundary>
    </div>
  )
}

function CustomersTable({ data, table }: { data: Data; table: TableState }) {
  const t = useTranslations("Customers")
  const locale = useLocale()
  const now = useHistoryNow()
  const insights = data.canInsights
  const date = useMemo(() => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: data.timeZone }), [locale, data.timeZone])
  const index = useMemo(() => segmentIndex(data.customers, now), [data.customers, now])
  const segment = (insights ? (SEGMENTS as readonly string[]).find((s) => s === table.filters.segment) : undefined) as Segment | undefined
  const needle = table.search.trim().toLowerCase()
  // Newest purchase first (the list arrives in that order); the pills and the search combine.
  const rows = data.customers.filter(
    (c) =>
      (segment === undefined || index.members[segment].has(c.key)) &&
      (needle === "" || (c.name ?? "").toLowerCase().includes(needle) || (c.phone ?? "").includes(needle)),
  )
  const pages = useLocalPages(rows, table)
  const [editing, setEditing] = useState<PickedCustomer | null>(null)
  const edit = (c: Row) => (c.customerId && data.canEdit ? () => setEditing({ _id: c.customerId as PickedCustomer["_id"], name: c.name, phone: c.phone }) : undefined)
  const columns: Column<Row>[] = [
    { id: "name", header: t("name"), mobile: "title", className: "max-w-56 truncate", cell: (c) => c.name ?? t("noName") },
    {
      id: "phone",
      header: t("phone"),
      muted: true,
      hideBelow: insights ? "lg" : undefined,
      mobile: insights ? undefined : "subtitle",
      className: "whitespace-nowrap tabular-nums",
      cell: (c) => (c.phone ? <a href={`tel:${c.phone}`} className="underline underline-offset-2 focus-ring">{formatWhatsapp(c.phone)}</a> : "—"),
    },
    ...(insights
      ? ([
          { id: "orders", header: t("orders"), className: "tabular-nums", mobile: "meta", cell: (c) => t("ordersLine", { orders: c.orders, items: c.items }) },
          { id: "spent", header: t("spent"), className: "font-semibold tabular-nums", mobile: "trailing", cell: (c) => formatMoney(c.spent, data.currency, locale) },
          {
            id: "last",
            header: t("last"),
            hideBelow: "xl",
            muted: true,
            className: "whitespace-nowrap",
            cell: (c) => (
              <span className="inline-flex flex-col leading-tight">
                <span>{`${date.format(c.lastAt)} · ${c.lastProduct}`}</span>
                <span className={cn("text-xs", isInactive(c.lastAt, now) && "font-medium text-foreground")}>{t("daysAgo", { days: daysSince(c.lastAt, now) })}</span>
              </span>
            ),
          },
        ] satisfies Column<Row>[])
      : []),
  ]
  return (
    <>
    {insights ? (
      <div role="group" aria-label={t("pills.label")} className="flex flex-wrap gap-2">
        {SEGMENTS.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={(segment ?? "all") === s}
            onClick={() => table.setFilters({ segment: s === "all" ? "" : s })}
            className={cn("focus-ring inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-sm md:min-h-9", (segment ?? "all") === s ? "chip-selected" : "bg-card")}
          >
            {t(`pills.${s}`)}
            <span className="tabular-nums opacity-70">{index.counts[s]}</span>
          </button>
        ))}
      </div>
    ) : null}
    <DataTable
      label={t("title")}
      columns={columns}
      rows={pages.rows}
      getRowId={(c) => c.key}
      loading={pages.loading}
      skeletonRows={table.size}
      empty={{ icon: <ContactIcon />, title: table.filtered ? t("emptyFilter") : t("emptyTitle"), body: table.filtered ? undefined : t("emptyBody") }}
      // Inactive customers (60+ days) get a soft warm tint; the open row's highlight wins.
      rowClassName={(c) => (insights && isInactive(c.lastAt, now) ? "bg-blush/50" : undefined)}
      rowAction={(c) => (
        <Button type="button" variant="outline" size="sm" aria-label={t("details.open", { name: c.name ?? c.phone ?? t("noName") })} onClick={() => table.openRow(c.key)}>
          {t("details.view")}
        </Button>
      )}
      onRowOpen={(c) => table.openRow(c.key)}
      activeRowId={table.open}
      onClearFilters={table.filtered ? table.clearFilters : undefined}
      footer={<TablePagination pages={pages} page={table.page} size={table.size} onPage={table.setPage} onSize={table.setSize} />}
    />
    <DetailsDrawer openId={table.open} onClose={table.closeRow} title={t("details.title")}>
      {(key) => {
        const customer = data.customers.find((c) => c.key === key) ?? null
        return <CustomerDetails customer={customer} timeZone={data.timeZone} canInsights={insights} onEdit={customer ? edit(customer) : undefined} />
      }}
    </DetailsDrawer>
    <EditCustomerDialog customer={editing} country={data.country} onClose={() => setEditing(null)} />
    </>
  )
}
