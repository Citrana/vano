"use client"

import { LockIcon, ReceiptIcon } from "lucide-react"
import { useFormatter, useLocale, useTranslations } from "next-intl"
import { HISTORY_FILTERS, displayStatus, type HistoryFilter } from "../../../convex/lib/paymentHistory"
import { formatMoney } from "../../../convex/lib/money"
import { api } from "../../../convex/_generated/api"
import { DataTable, TableBoundary } from "@/components/data-table/data-table"
import { FilterPills } from "@/components/data-table/filter-pills"
import { TablePagination } from "@/components/data-table/table-pagination"
import type { Column } from "@/components/data-table/types"
import { useTablePages } from "@/components/data-table/use-table-pages"
import { useTableState, type TableState } from "@/components/data-table/use-table-state"
import { PageTitle } from "@/components/shell/page-title"
import { EmptyState, LoadingState } from "@/components/states/states"
import { Badge } from "@/components/ui/badge"
import { useHistoryNow } from "@/features/sales-records/use-history-now"
import { PaymentDetailList, ReceiptButton, TestControls, usePaymentDetails, type PaymentRow } from "./payment-history"
import { PaymentStatusBadge } from "./payment-status-badge"
import { PAYMENTS_SPEC } from "./table-spec"
import { useMyBilling } from "./use-billing"
import { usePlanName } from "./use-plan-catalog"

/**
 * The "Payment history" tab: the shared list (date, plan, amount, status,
 * receipt) with status pills in the address and numbered pages. A row opens
 * in place to show the receipt lines. A pending payment older than an hour
 * reads "Expired" (display only, `lib/paymentHistory.ts`).
 */
export function PaymentHistoryPage() {
  const t = useTranslations("Billing")
  const te = useTranslations("Errors")
  const billing = useMyBilling()
  const table = useTableState(PAYMENTS_SPEC)
  const filter = (HISTORY_FILTERS as readonly string[]).includes(table.filters.status) ? (table.filters.status as HistoryFilter) : "all"

  if (billing === undefined) return <LoadingState />
  if (billing === null) return <EmptyState icon={<LockIcon />} title={te("FORBIDDEN")} />

  return (
    <div className="flex flex-col gap-4">
      <PageTitle
        title={t("historyTitle")}
        action={billing.payments.paystackTest ? <Badge variant="secondary">{t("testPayment")}</Badge> : null}
      />
      <FilterPills
        label={t("history.pillsLabel")}
        values={HISTORY_FILTERS}
        selected={filter}
        onSelect={(value) => table.setFilters({ status: value })}
        labelOf={(value) => t(`history.pills.${value}`)}
      />
      <TableBoundary>
        <HistoryTable filter={filter} table={table} testMode={billing.payments.testMode} />
      </TableBoundary>
    </div>
  )
}

function HistoryTable({ filter, table, testMode }: { filter: HistoryFilter; table: TableState; testMode: boolean }) {
  const t = useTranslations("Billing")
  const planName = usePlanName()
  const format = useFormatter()
  const locale = useLocale()
  const now = useHistoryNow()
  const pages = useTablePages(api.billing.payments, { filter, now }, { page: table.page, size: table.size, setPage: table.setPage })

  const columns: Column<PaymentRow>[] = [
    {
      id: "date",
      header: t("history.columns.date"),
      mobile: "meta",
      muted: true,
      className: "whitespace-nowrap tabular-nums",
      cell: (p) => format.dateTime(new Date(p.createdAt), { dateStyle: "medium", timeStyle: "short" }),
    },
    { id: "plan", header: t("history.columns.plan"), mobile: "title", cell: (p) => (
        <>
          {planName(p.plan)}
          <span className="text-muted-foreground"> · {t("history.period", { count: p.periodMonths })}</span>
        </>
      ),
    },
    {
      id: "amount",
      header: t("history.columns.amount"),
      mobile: "subtitle",
      className: "whitespace-nowrap font-semibold tabular-nums",
      cell: (p) => formatMoney(p.amountMinor, p.currency, locale),
    },
    {
      id: "status",
      header: t("history.columns.status"),
      mobile: "trailing",
      cell: (p) => <PaymentStatusBadge status={displayStatus(p, now)} />,
    },
  ]

  return (
    <DataTable
      label={t("historyTitle")}
      columns={columns}
      rows={pages.rows}
      getRowId={(p) => p._id}
      loading={pages.loading}
      skeletonRows={table.size}
      stickyHeader={false}
      empty={
        filter === "all"
          ? { icon: <ReceiptIcon />, title: t("historyEmptyTitle"), body: t("historyEmptyBody") }
          : { icon: <ReceiptIcon />, title: t("history.filteredEmptyTitle"), body: t("history.filteredEmptyBody") }
      }
      onRowOpen={() => undefined}
      renderExpanded={(p) => <PaymentDetails payment={p} testMode={testMode} />}
      rowAction={(p) => (p.status === "succeeded" ? <ReceiptButton payment={p} /> : null)}
      footer={<TablePagination pages={pages} page={table.page} size={table.size} onPage={table.setPage} onSize={table.setSize} sizes={PAYMENTS_SPEC.pageSizes} />}
    />
  )
}

/** The expanded row: the receipt lines, plus the development buttons for a pending mock payment (by its stored status, so development can still finish it). */
function PaymentDetails({ payment, testMode }: { payment: PaymentRow; testMode: boolean }) {
  const rows = usePaymentDetails(payment)
  return (
    <div className="flex flex-col gap-3">
      <PaymentDetailList rows={rows} />
      {testMode && payment.status === "pending" && payment.provider === "mock" ? <TestControls paymentId={payment._id} /> : null}
    </div>
  )
}
