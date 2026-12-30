"use client"

import { useQuery } from "convex/react"
import { ReceiptIcon } from "lucide-react"
import { useFormatter, useLocale, useTranslations } from "next-intl"
import Link from "next/link"
import { useMemo, useState } from "react"
import { api } from "../../../../convex/_generated/api"
import { formatMoney } from "../../../../convex/lib/money"
import type { PlanId } from "../../../../convex/lib/plans"
import type { PaymentStatus } from "../../../../convex/payments/types"
import { PageTitle } from "@/components/shell/page-title"
import { EmptyState, LoadingState } from "@/components/states/states"
import { DataTable, TableBoundary } from "@/components/data-table/data-table"
import { DetailItem, DetailList } from "@/components/data-table/detail-list"
import { DetailsDrawer } from "@/components/data-table/details-drawer"
import { filterDefs } from "@/components/data-table/filters"
import { StatusTag } from "@/components/data-table/status-tag"
import { TablePagination } from "@/components/data-table/table-pagination"
import { TableToolbar } from "@/components/data-table/table-toolbar"
import { useTablePages } from "@/components/data-table/use-table-pages"
import { useTableState, type TableState } from "@/components/data-table/use-table-state"
import { dayRange } from "@/components/data-table/url-state"
import { useAdminViewer } from "../shell/use-admin-viewer"
import { adminHref } from "../shell/hrefs"
import { usePaymentColumns } from "./payment-columns"
import { PaymentsStats } from "./payments-stats"
import type { StatsRange } from "./stats-range"
import type { PaymentMethod } from "../../../../convex/lib/paymentMethods"
import { PAYMENTS_SPEC } from "./table-spec"
import { usePlanName } from "@/features/billing/use-plan-catalog"

/** /admin/payments: every plan payment, newest first. The URL can preset the filters (`?status=failed`). */
export function PaymentsSection() {
  const t = useTranslations("AdminBilling")
  const ts = useTranslations("Billing.paymentStatus")
  const tm = useTranslations("Billing.change.methods")
  const planName = usePlanName()
  const { viewer } = useAdminViewer()
  const canStats = viewer?.permissions.includes("billing.viewStats") ?? false
  const [range, setRange] = useState<StatsRange>("thisMonth")
  // Live payments only, unless asked: the cards and the table follow the same switch (super admins).
  const [includeTest, setIncludeTest] = useState(false)
  const filters = useMemo(
    () =>
      filterDefs(PAYMENTS_SPEC, {
        status: { label: t("status"), allLabel: t("allStatuses"), optionLabel: (s) => ts(s as PaymentStatus) },
        plan: { label: t("plan"), allLabel: t("allPlans"), optionLabel: (p) => planName(p as PlanId) },
        method: { label: t("method"), allLabel: t("allMethods"), optionLabel: (m) => tm(m as PaymentMethod) },
        period: { label: t("period"), allLabel: t("allPeriods"), optionLabel: (m) => t("months", { count: Number(m) }) },
        from: { label: t("date") },
      }),
    [t, ts, tm, planName],
  )
  const table = useTableState(PAYMENTS_SPEC)

  return (
    <div className="flex flex-col gap-4">
      <PageTitle title={t("paymentsTitle")} />
      {canStats ? (
        <PaymentsStats
          range={range}
          onRange={setRange}
          includeTest={includeTest}
          onIncludeTest={setIncludeTest}
          method={(table.filters.method || undefined) as PaymentMethod | undefined}
        />
      ) : null}
      <TableToolbar table={table} filters={filters} search={{ label: t("search"), placeholder: t("searchPlaceholder") }} />
      <TableBoundary>
        <PaymentsTable table={table} hideTest={canStats && !includeTest} />
      </TableBoundary>
      <DetailsDrawer openId={table.open} onClose={table.closeRow} title={t("paymentTitle")}>
        {(id) => <PaymentDetails paymentId={id} />}
      </DetailsDrawer>
    </div>
  )
}

function PaymentsTable({ table, hideTest }: { table: TableState; hideTest: boolean }) {
  const t = useTranslations("AdminBilling")
  const columns = usePaymentColumns({ showShop: true })
  const { filters } = table
  const pages = useTablePages(
    api.admin.billing.payments,
    {
      search: table.search || undefined,
      plan: (filters.plan || undefined) as PlanId | undefined,
      status: (filters.status || undefined) as PaymentStatus | undefined,
      method: (filters.method || undefined) as PaymentMethod | undefined,
      period: filters.period ? (Number(filters.period) as 1 | 3 | 6 | 12) : undefined,
      hideTest: hideTest || undefined,
      ...dayRange({ from: filters.from, to: filters.to }),
      order: table.search ? undefined : table.order,
    },
    table,
  )

  return (
    <DataTable
      label={t("paymentsTitle")}
      columns={columns}
      rows={pages.rows}
      getRowId={(r) => r._id}
      loading={pages.loading}
      skeletonRows={table.size}
      empty={{
        icon: <ReceiptIcon />,
        title: t("emptyPaymentsTitle"),
        body: table.filtered ? t("emptyFilteredBody") : t("emptyPaymentsBody"),
      }}
      onClearFilters={table.filtered ? table.clearFilters : undefined}
      onRowOpen={(r) => table.openRow(r._id)}
      activeRowId={table.open}
      sort={{ columnId: "date", order: table.order, onChange: table.setOrder, disabled: table.search !== "" }}
      footer={<TablePagination pages={pages} page={table.page} size={table.size} onPage={table.setPage} onSize={table.setSize} />}
    />
  )
}

/** The payment drawer: every field, and the way to the shop. */
function PaymentDetails({ paymentId }: { paymentId: string }) {
  const t = useTranslations("AdminBilling")
  const planName = usePlanName()
  const format = useFormatter()
  const locale = useLocale()
  const { viewer } = useAdminViewer()
  const payment = useQuery(api.admin.billing.payment, { paymentId })

  if (payment === undefined) return <LoadingState />
  if (payment === null) return <EmptyState icon={<ReceiptIcon />} title={t("paymentNotFoundTitle")} body={t("paymentNotFoundBody")} />
  const date = (ms: number) => format.dateTime(new Date(ms), { dateStyle: "medium", timeStyle: "short" })

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-2xl font-bold tabular-nums">{formatMoney(payment.amountMinor, payment.currency, locale)}</p>
        <StatusTag kind="payment" status={payment.status} />
      </div>
      <DetailList className="rounded-xl border bg-card p-4">
        <DetailItem label={t("shop")}>{payment.shopName}</DetailItem>
        <DetailItem label={t("plan")}>{planName(payment.plan)}</DetailItem>
        <DetailItem label={t("date")}>{date(payment.createdAt)}</DetailItem>
        <DetailItem label={t("completed")}>{payment.completedAt ? date(payment.completedAt) : "—"}</DetailItem>
        <DetailItem label={t("provider")}>{payment.provider}</DetailItem>
        <DetailItem label={t("reference")}>{payment.providerRef ?? "—"}</DetailItem>
      </DetailList>
      {viewer?.permissions.includes("shops.view") ? (
        <Link href={adminHref.shop(payment.shopId)} className="self-start text-sm font-medium hover:underline">
          {t("openShop")}
        </Link>
      ) : null}
    </>
  )
}
