"use client"

import { MailIcon, PlusIcon } from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
import Link from "next/link"
import { useMemo } from "react"
import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import type { CampaignStatus, CampaignType } from "../../../../convex/lib/campaigns/types"
import { PageTitle } from "@/components/shell/page-title"
import { DataTable, TableBoundary } from "@/components/data-table/data-table"
import { DetailsDrawer } from "@/components/data-table/details-drawer"
import { filterDefs } from "@/components/data-table/filters"
import { StatusTag } from "@/components/data-table/status-tag"
import { TablePagination } from "@/components/data-table/table-pagination"
import { TableToolbar } from "@/components/data-table/table-toolbar"
import type { Column } from "@/components/data-table/types"
import { useTablePages } from "@/components/data-table/use-table-pages"
import { useTableState, type TableState } from "@/components/data-table/use-table-state"
import { buttonVariants } from "@/components/ui/button"
import { cn } from "cn"
import { useAdminViewer } from "../shell/use-admin-viewer"
import { CampaignDetails } from "./campaign-details"
import { CAMPAIGNS_SPEC } from "./table-spec"

type Row = {
  _id: Id<"emailCampaigns">
  createdAt: number
  subject: string
  type: CampaignType
  status: CampaignStatus
  counts: { queued: number; sent: number; failed: number; skipped: number; cancelled: number }
  createdBy: string
}

/** /admin/emails: the history of campaigns with their delivery counts; a row opens its drawer. */
export function CampaignsSection() {
  const t = useTranslations("AdminEmails")
  const { viewer } = useAdminViewer()
  const table = useTableState(CAMPAIGNS_SPEC)
  const filters = useMemo(
    () => filterDefs(CAMPAIGNS_SPEC, { status: { label: t("statusLabel"), allLabel: t("allStatuses"), optionLabel: (s) => t(`status.${s as CampaignStatus}`) } }),
    [t],
  )
  const canSend = viewer?.permissions.includes("emails.send") ?? false

  return (
    <div className="flex flex-col gap-4">
      <PageTitle
        title={t("title")}
        action={
          canSend ? (
            <Link href="/admin/emails/new" className={cn(buttonVariants())}>
              <PlusIcon aria-hidden /> {t("new")}
            </Link>
          ) : undefined
        }
      />
      <TableToolbar table={table} filters={filters} />
      <TableBoundary>
        <CampaignsTable table={table} />
      </TableBoundary>
      <DetailsDrawer openId={table.open} onClose={table.closeRow} title={t("detailsTitle")}>
        {(id) => <CampaignDetails campaignId={id} />}
      </DetailsDrawer>
    </div>
  )
}

function CampaignsTable({ table }: { table: TableState }) {
  const t = useTranslations("AdminEmails")
  const format = useFormatter()
  const pages = useTablePages(
    api.admin.campaigns.list,
    { status: (table.filters.status || undefined) as CampaignStatus | undefined, order: table.order },
    table,
  )
  const columns: Column<Row>[] = [
    { id: "subject", header: t("subject"), cell: (r) => r.subject, className: "max-w-72", mobile: "title" },
    { id: "type", header: t("typeLabel"), cell: (r) => t(`types.${r.type}`), mobile: "subtitle" },
    { id: "status", header: t("statusLabel"), cell: (r) => <StatusTag kind="campaign" status={r.status} />, mobile: "trailing" },
    {
      id: "delivery",
      header: t("delivery"),
      cell: (r) => t("deliverySummary", { sent: r.counts.sent, failed: r.counts.failed, queued: r.counts.queued, skipped: r.counts.skipped }),
      muted: true,
      mobile: "meta",
    },
    {
      id: "created",
      header: t("created"),
      sortable: true,
      cell: (r) => format.dateTime(new Date(r.createdAt), { dateStyle: "medium" }),
      className: "whitespace-nowrap tabular-nums text-muted-foreground",
      hideBelow: "lg",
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
      empty={{ icon: <MailIcon />, title: t("emptyTitle"), body: t("emptyBody") }}
      onClearFilters={table.filtered ? table.clearFilters : undefined}
      onRowOpen={(r) => table.openRow(r._id)}
      activeRowId={table.open}
      sort={{ columnId: "created", order: table.order, onChange: table.setOrder }}
      footer={<TablePagination pages={pages} page={table.page} size={table.size} onPage={table.setPage} onSize={table.setSize} />}
    />
  )
}
