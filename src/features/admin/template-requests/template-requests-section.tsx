"use client"

import type { FunctionReturnType } from "convex/server"
import { LayoutTemplateIcon } from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
import { useMemo } from "react"
import { api } from "../../../../convex/_generated/api"
import type { ChangeStatus } from "../../../../convex/lib/changeRequests"
import { DataTable, TableBoundary } from "@/components/data-table/data-table"
import { DetailsDrawer } from "@/components/data-table/details-drawer"
import { filterDefs } from "@/components/data-table/filters"
import { StatusTag } from "@/components/data-table/status-tag"
import { TablePagination } from "@/components/data-table/table-pagination"
import { TableToolbar } from "@/components/data-table/table-toolbar"
import type { Column } from "@/components/data-table/types"
import { dayRange } from "@/components/data-table/url-state"
import { useTablePages } from "@/components/data-table/use-table-pages"
import { useTableState, type TableState } from "@/components/data-table/use-table-state"
import { PageTitle } from "@/components/shell/page-title"
import { TEMPLATE_REQUESTS_SPEC } from "./table-spec"
import { TemplateRequestDetails } from "./template-request-details"

type Row = FunctionReturnType<typeof api.admin.templateRequests.list>["page"][number]

/**
 * /admin/template-requests: the review queue for template switches, pending
 * first. Filters, page and the open request live in the URL.
 */
export function TemplateRequestsSection() {
  const t = useTranslations("AdminTemplateRequests")
  const ts = useTranslations("ChangeRequests.status")

  const filters = useMemo(
    () =>
      filterDefs(TEMPLATE_REQUESTS_SPEC, {
        status: { label: t("status"), allLabel: t("allStatuses"), optionLabel: (s) => ts(s as ChangeStatus) },
        from: { label: t("askedOn") },
      }),
    [t, ts],
  )
  const table = useTableState(TEMPLATE_REQUESTS_SPEC)

  return (
    <div className="flex flex-col gap-4">
      <PageTitle title={t("title")} />
      <TableToolbar table={table} filters={filters} search={{ label: t("search"), placeholder: t("searchPlaceholder") }} />
      <TableBoundary>
        <TemplateRequestsTable table={table} />
      </TableBoundary>
      <DetailsDrawer openId={table.open} onClose={table.closeRow} title={t("detailsTitle")} wide>
        {(id) => <TemplateRequestDetails requestId={id} />}
      </DetailsDrawer>
    </div>
  )
}

function TemplateRequestsTable({ table }: { table: TableState }) {
  const t = useTranslations("AdminTemplateRequests")
  const names = useTranslations("ShopTemplates.names")
  const format = useFormatter()
  const { filters } = table
  const pages = useTablePages(
    api.admin.templateRequests.list,
    {
      search: table.search || undefined,
      status: (filters.status || undefined) as ChangeStatus | undefined,
      ...dayRange({ from: filters.from, to: filters.to }),
      order: table.search ? undefined : table.order,
    },
    table,
  )

  const columns: Column<Row>[] = [
    { id: "shop", header: t("shop"), cell: (r) => r.shopName, className: "max-w-44", mobile: "title" },
    {
      id: "change",
      header: t("change"),
      mobile: "subtitle",
      cell: (r) => `${names(r.fromTemplate)} → ${names(r.toTemplate)}`,
    },
    { id: "status", header: t("status"), cell: (r) => <StatusTag kind="change" status={r.status} />, mobile: "trailing" },
    {
      id: "asked",
      header: t("askedOn"),
      sortable: true,
      cell: (r) => format.dateTime(new Date(r._creationTime), { dateStyle: "medium" }),
      className: "whitespace-nowrap tabular-nums text-muted-foreground",
    },
  ]

  return (
    <DataTable
      label={t("title")}
      columns={columns}
      rows={pages.rows}
      getRowId={(r) => r._id}
      loading={pages.loading}
      skeletonRows={table.size}
      empty={{ icon: <LayoutTemplateIcon />, title: t("emptyTitle"), body: t("emptyBody") }}
      onClearFilters={table.filtered ? table.clearFilters : undefined}
      onRowOpen={(r) => table.openRow(r._id)}
      activeRowId={table.open}
      sort={{ columnId: "asked", order: table.order, onChange: table.setOrder, disabled: table.search !== "" }}
      footer={<TablePagination pages={pages} page={table.page} size={table.size} onPage={table.setPage} onSize={table.setSize} />}
    />
  )
}
