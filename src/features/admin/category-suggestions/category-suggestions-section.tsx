"use client"

import { useMutation } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { TagsIcon } from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
import { useMemo } from "react"
import { toast } from "sonner"
import { api } from "../../../../convex/_generated/api"
import type { SuggestionStatus } from "../../../../convex/lib/categorySuggestions"
import { DataTable, TableBoundary } from "@/components/data-table/data-table"
import { filterDefs } from "@/components/data-table/filters"
import { StatusTag } from "@/components/data-table/status-tag"
import { TablePagination } from "@/components/data-table/table-pagination"
import { TableToolbar } from "@/components/data-table/table-toolbar"
import type { Column } from "@/components/data-table/types"
import { useTablePages } from "@/components/data-table/use-table-pages"
import { useTableState, type TableState } from "@/components/data-table/use-table-state"
import { PageTitle } from "@/components/shell/page-title"
import { Button } from "@/components/ui/button"
import { useErrorMessage } from "@/lib/use-error-message"
import { useAdminViewer } from "../shell/use-admin-viewer"
import { CATEGORY_SUGGESTIONS_SPEC } from "./table-spec"

type Row = FunctionReturnType<typeof api.admin.categorySuggestions.list>["page"][number]

/**
 * /admin/category-suggestions: what sellers asked for with "Suggest a
 * category" (CLAUDE.md "Categories"). New ones first; marking one handled is
 * logged. Adding the category itself is a change to the central list.
 */
export function CategorySuggestionsSection() {
  const t = useTranslations("AdminCategorySuggestions")
  const filters = useMemo(
    () =>
      filterDefs(CATEGORY_SUGGESTIONS_SPEC, {
        status: { label: t("status"), allLabel: t("allStatuses"), optionLabel: (s) => t(s as SuggestionStatus) },
      }),
    [t],
  )
  const table = useTableState(CATEGORY_SUGGESTIONS_SPEC)
  return (
    <div className="flex flex-col gap-4">
      <PageTitle title={t("title")} />
      <TableToolbar table={table} filters={filters} />
      <TableBoundary>
        <SuggestionsTable table={table} />
      </TableBoundary>
    </div>
  )
}

function SuggestionsTable({ table }: { table: TableState }) {
  const t = useTranslations("AdminCategorySuggestions")
  const format = useFormatter()
  const errorMessage = useErrorMessage()
  const decide = useMutation(api.admin.categorySuggestions.decide)
  const { viewer } = useAdminViewer()
  const canManage = viewer?.permissions.includes("categorySuggestions.manage") ?? false
  const { filters } = table
  const pages = useTablePages(
    api.admin.categorySuggestions.list,
    { status: (filters.status || undefined) as SuggestionStatus | undefined, order: table.order },
    table,
  )

  async function mark(row: Row, status: "done" | "declined") {
    try {
      await decide({ suggestionId: row._id, status })
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  const columns: Column<Row>[] = [
    { id: "name", header: t("name"), cell: (r) => r.name, className: "max-w-48 font-medium", mobile: "title" },
    { id: "shop", header: t("shop"), cell: (r) => r.shopName, mobile: "subtitle" },
    { id: "note", header: t("note"), cell: (r) => r.note ?? <span className="text-muted-foreground">{t("noNote")}</span>, className: "max-w-64 truncate" },
    { id: "status", header: t("status"), cell: (r) => <StatusTag kind="categorySuggestion" status={r.status} />, mobile: "trailing" },
    {
      id: "asked",
      header: t("askedOn"),
      sortable: true,
      cell: (r) => format.dateTime(new Date(r._creationTime), { dateStyle: "medium" }),
      className: "whitespace-nowrap tabular-nums text-muted-foreground",
    },
    {
      id: "actions",
      header: t("actions"),
      cell: (r) =>
        r.status === "new" && canManage ? (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => void mark(r, "done")}>
              {t("markDone")}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => void mark(r, "declined")}>
              {t("markDeclined")}
            </Button>
          </div>
        ) : null,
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
      empty={{ icon: <TagsIcon />, title: t("emptyTitle"), body: t("emptyBody") }}
      onClearFilters={table.filtered ? table.clearFilters : undefined}
      onRowOpen={() => {}}
      sort={{ columnId: "asked", order: table.order, onChange: table.setOrder }}
      footer={<TablePagination pages={pages} page={table.page} size={table.size} onPage={table.setPage} onSize={table.setSize} />}
    />
  )
}
