"use client"

import { useQuery } from "convex/react"
import { ContactIcon } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useRouter } from "next/navigation"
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
import { PlanLockCard } from "@/features/billing/plan-lock-card"
import { CUSTOMERS_SPEC } from "./table-spec"
import { useState } from "react"
import { CurrencySwitch } from "@/components/stats/currency-switch"
import { Button } from "@/components/ui/button"
import { PencilIcon } from "lucide-react"
import { EditCustomerDialog, type PickedCustomer } from "./edit-customer-dialog"

type Data = Extract<NonNullable<ReturnType<typeof useQuery<typeof api.customers.list>>>, { locked: false }>
type Row = Data["customers"][number]

/**
 * The customer list (Business, `customerList`): people the seller typed
 * when recording sales, with what they spent after returns. Personal data:
 * the menu item and the server need `ownCustomers.view`.
 */
export function CustomersPage() {
  const t = useTranslations("Customers")
  const table = useTableState(CUSTOMERS_SPEC)
  const [picked, setPicked] = useState<Currency | null>(null)
  const data = useQuery(api.customers.list, { currency: picked ?? undefined })
  if (data === undefined) return <LoadingState />
  if (data.locked) {
    return (
      <div className="flex flex-col gap-5">
        <PageTitle title={t("title")} />
        <PlanLockCard feature="customerList" title={(plan) => t("lock.title", { plan })} body={t("lock.body")} action={(plan) => t("lock.action", { plan })} />
      </div>
    )
  }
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
  const router = useRouter()
  const date = useMemo(() => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: data.timeZone }), [locale, data.timeZone])
  const needle = table.search.trim().toLowerCase()
  const rows = data.customers
    .filter((c) => needle === "" || (c.name ?? "").toLowerCase().includes(needle) || (c.phone ?? "").includes(needle))
    .sort((a, b) => (table.order === "asc" ? 1 : -1) * (a.lastAt - b.lastAt))
  const pages = useLocalPages(rows, table)
  const [editing, setEditing] = useState<PickedCustomer | null>(null)
  const columns: Column<Row>[] = [
    { id: "name", header: t("name"), mobile: "title", className: "max-w-56 truncate", cell: (c) => c.name ?? t("noName") },
    {
      id: "phone",
      header: t("phone"),
      muted: true,
      hideBelow: "lg",
      className: "whitespace-nowrap tabular-nums",
      cell: (c) => (c.phone ? <a href={`tel:${c.phone}`} className="underline underline-offset-2 focus-ring">{formatWhatsapp(c.phone)}</a> : "—"),
    },
    { id: "orders", header: t("orders"), className: "tabular-nums", mobile: "meta", cell: (c) => t("ordersLine", { orders: c.orders, items: c.items }) },
    { id: "spent", header: t("spent"), className: "font-semibold tabular-nums", mobile: "trailing", cell: (c) => formatMoney(c.spent, data.currency, locale) },
    {
      id: "last",
      header: t("last"),
      sortable: true,
      hideBelow: "xl",
      muted: true,
      className: "whitespace-nowrap",
      cell: (c) => `${date.format(c.lastAt)} · ${c.lastProduct}`,
    },
    {
      id: "edit",
      header: "",
      className: "w-12",
      cell: (c) =>
        c.customerId && data.canEdit ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t("edit.action", { name: c.name ?? c.phone ?? t("noName") })}
            // The row opens the customer's sales; this only edits.
            onClick={(event) => {
              event.stopPropagation()
              setEditing({ _id: c.customerId as PickedCustomer["_id"], name: c.name, phone: c.phone })
            }}
          >
            <PencilIcon aria-hidden />
          </Button>
        ) : null,
    },
  ]
  return (
    <>
    <DataTable
      label={t("title")}
      columns={columns}
      rows={pages.rows}
      getRowId={(c) => c.key}
      loading={pages.loading}
      skeletonRows={table.size}
      empty={{ icon: <ContactIcon />, title: table.filtered ? t("emptyFilter") : t("emptyTitle"), body: table.filtered ? undefined : t("emptyBody") }}
      // A customer opens their sales (the Sales search matches the customer name).
      onRowOpen={(c) => (c.name ? router.push(`/dashboard/sales?q=${encodeURIComponent(c.name)}`) : undefined)}
      onClearFilters={table.filtered ? table.clearFilters : undefined}
      sort={{ columnId: "last", order: table.order, onChange: table.setOrder }}
      footer={<TablePagination pages={pages} page={table.page} size={table.size} onPage={table.setPage} onSize={table.setSize} />}
    />
    <EditCustomerDialog customer={editing} country={data.country} onClose={() => setEditing(null)} />
    </>
  )
}
