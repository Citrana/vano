"use client"

import { useQuery } from "convex/react"
import { BoxesIcon, DownloadIcon, LockIcon, PlusIcon, TagIcon } from "lucide-react"
import { useFormatter, useLocale, useTranslations } from "next-intl"
import { useMemo, useState } from "react"
import { cn } from "cn"
import { api } from "../../../convex/_generated/api"
import { CATEGORY_GROUPS } from "../../../convex/lib/catalog"
import { formatMoney } from "../../../convex/lib/money"
import { AGE_KEYS, STOCK_STATUSES, type StockStatus } from "../../../convex/lib/stockPage"
import { DataTable, TableBoundary } from "@/components/data-table/data-table"
import { filterDefs } from "@/components/data-table/filters"
import { TablePagination } from "@/components/data-table/table-pagination"
import { TableToolbar } from "@/components/data-table/table-toolbar"
import { useLocalPages } from "@/components/data-table/use-table-pages"
import { useTableState, type TableState } from "@/components/data-table/use-table-state"
import { PageTitle } from "@/components/shell/page-title"
import { EmptyState, LoadingState } from "@/components/states/states"
import { StatTile } from "@/components/stats/stat-tile"
import { Button } from "@/components/ui/button"
import { downloadText } from "../analytics/csv"
import { PlanLockCard } from "../billing/plan-lock-card"
import { SalesLockCard } from "../sales/sales-list"
import { useHistoryNow } from "../sales-records/use-history-now"
import { AddStockDialog } from "./add-stock-dialog"
import { useStockColumns, type StockRow } from "./stock-columns"
import { StockRowDetail } from "./stock-row-detail"
import { stockCsv } from "./stock-csv"
import { QuickOfferDialog } from "./quick-offer-dialog"
import { matchesStock, sortNotSelling, STOCK_SPEC } from "./table-spec"

type Overview = NonNullable<ReturnType<typeof useQuery<typeof api.stock.overview>>>

/**
 * The seller's Stock page (CLAUDE.md "Stock"): what's left and what's
 * selling. Summary tiles, status pills with counts, search + category, and
 * the shared list with an expandable history per product. Everything is
 * loaded whole, so filters and pages run in the browser (the address keeps
 * them). Roles come from `viewer.permissions`; the server checks again.
 */
export function StockPage() {
  const t = useTranslations("Stock")
  const now = useHistoryNow()
  const data = useQuery(api.stock.overview, { now })
  const viewer = useQuery(api.users.viewer, {})
  const shop = useQuery(api.shops.myShop, {})
  const table = useTableState(STOCK_SPEC)
  const [adding, setAdding] = useState(false)
  const [exportLocked, setExportLocked] = useState(false)
  if (data === undefined || viewer === undefined || shop === undefined) return <LoadingState />
  if (shop === null) return null // SellerGate redirects to onboarding
  const permissions = viewer?.permissions ?? []
  // A suspended shop is read-only (the banner explains why).
  const canManage = shop.status !== "suspended" && permissions.includes("ownStock.manage")
  const canSeeSales = permissions.includes("ownSales.manage")
  // Offers: owner, Managers and Editors (the server checks again; the plan decides `data.canSell`).
  const canOffer = shop.status !== "suspended" && permissions.includes("ownOffers.manage")
  return (
    <div className="flex flex-col gap-5">
      <PageTitle
        title={t("title")}
        subtitle={t("subtitle")}
        action={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <ExportButton data={data} table={table} locked={exportLocked} onLocked={() => setExportLocked((v) => !v)} />
            {canManage && data.rows.length > 0 ? (
              <Button type="button" onClick={() => setAdding(true)}>
                <PlusIcon />
                {t("add.title")}
              </Button>
            ) : null}
          </div>
        }
      />
      {exportLocked && !data.canExport ? (
        <PlanLockCard feature="stockExport" title={(plan) => t("export.lockTitle", { plan })} body={t("export.lockBody")} action={(plan) => t("export.lockAction", { plan })} />
      ) : null}
      {data.rows.length === 0 ? (
        <EmptyState icon={<BoxesIcon />} title={t("emptyTitle")} body={t("emptyBody")} />
      ) : (
        <>
          <Summary data={data} />
          <StockList data={data} table={table} canManage={canManage} canSeeSales={canSeeSales} canOffer={canOffer} />
          <AddStockDialog open={adding} onOpenChange={setAdding} rows={data.rows} />
        </>
      )}
    </div>
  )
}

function Summary({ data }: { data: Overview }) {
  const t = useTranslations("Stock.summary")
  const locale = useLocale()
  // "Not selling: X items, KES Y tied up": only for those who see values (owner, Managers).
  const stuck = data.tiedUp !== null && data.tiedUp.count > 0 ? data.tiedUp : null
  return (
    <dl className={cn("grid grid-cols-2 gap-3", stuck ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-3")}>
      <StatTile tone="card" label={t("units")} value={data.units} />
      {data.value !== null ? <StatTile tone="card" label={t("value")} value={formatMoney(data.value, data.currency, locale)} /> : null}
      <StatTile
        tone="card"
        label={t("attention")}
        className={data.value === null ? undefined : "col-span-2 sm:col-span-1"}
        value={
          <span className="flex flex-wrap gap-x-2 text-base sm:text-lg">
            <span className={cn(data.counts.runningLow > 0 && "text-tag-warning-foreground")}>{t("runningLow", { count: data.counts.runningLow })}</span>
            <span aria-hidden>·</span>
            <span className={cn(data.counts.soldOut > 0 && "text-destructive")}>{t("soldOut", { count: data.counts.soldOut })}</span>
          </span>
        }
      />
      {stuck ? (
        <StatTile
          tone="card"
          label={t("notSelling")}
          value={<span className="text-base sm:text-lg">{t("tiedUp", { count: stuck.count, amount: formatMoney(stuck.value, data.currency, locale) })}</span>}
        />
      ) : null}
    </dl>
  )
}

function StockList({ data, table, canManage, canSeeSales, canOffer }: { data: Overview; table: TableState; canManage: boolean; canSeeSales: boolean; canOffer: boolean }) {
  const t = useTranslations("Stock")
  const tc = useTranslations("Categories")
  // Relative dates ("2 months ago") against one fixed `now` for the life of the page.
  const [now] = useState(() => Date.now())
  const status = table.filters.status ?? ""
  const age = status === "notSelling" ? (table.filters.age ?? "") : ""
  const view = status === "notSelling"
  const columns = useStockColumns(now, view)
  const [offerFor, setOfferFor] = useState<StockRow[] | null>(null)
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [lockOpen, setLockOpen] = useState(false)
  const filters = useMemo(
    () =>
      filterDefs(STOCK_SPEC, {
        status: { label: t("filters.status"), allLabel: t("filters.allStatuses"), optionLabel: (s) => (s === "notSelling" ? t("status.notSelling") : t(`status.${s as StockStatus}`)) },
        age: { label: t("filters.age"), allLabel: t("age.all"), optionLabel: (k) => t(`age.${k as (typeof AGE_KEYS)[number]}`) },
        category: {
          label: t("filters.category"),
          allLabel: t("filters.allCategories"),
          options: CATEGORY_GROUPS.flatMap((g) => g.categories.map((c) => ({ value: c, label: tc(c), group: tc(`groups.${g.key}`) }))),
        },
      }).filter((f) => f.kind === "select" && f.key === "category"),
    [t, tc],
  )
  const rows = useMemo(() => {
    const matching = data.rows.filter((r) => matchesStock(r, { search: table.search, category: table.filters.category ?? "", status, age }))
    return view ? sortNotSelling(matching) : matching
  }, [data.rows, table.search, table.filters.category, status, age, view])
  const pages = useLocalPages(rows, table)

  function putOnSale(list: StockRow[]) {
    if (!data.canSell) setLockOpen(true)
    else setOfferFor(list)
  }
  const offerHere = view && canOffer
  return (
    <div className="flex flex-col gap-4">
      <StatusPills counts={data.counts} value={status} onChange={(s) => { setSelected(new Set()); table.setFilters({ status: s, age: "" }) }} />
      {view ? <AgeChips bands={data.bands} value={age} onChange={(k) => { setSelected(new Set()); table.setFilters({ age: k }) }} /> : null}
      {lockOpen && !data.canSell ? <SalesLockCard hasSales={false} /> : null}
      <TableToolbar table={table} filters={filters} inlineFilters search={{ label: t("search"), placeholder: t("search") }} />
      <TableBoundary>
        <DataTable
          label={t("title")}
          columns={columns}
          rows={pages.rows}
          getRowId={(r) => r._id}
          loading={pages.loading}
          skeletonRows={table.size}
          empty={view && !table.filtered ? { icon: <BoxesIcon />, title: t("notSelling.emptyTitle"), body: t("notSelling.emptyBody") } : { icon: <BoxesIcon />, title: t("emptyFilter") }}
          onClearFilters={table.filtered ? table.clearFilters : undefined}
          onRowOpen={(r) => table.openRow(r._id)}
          calm
          renderExpanded={(r: StockRow) => <StockRowDetail row={r} canManage={canManage} canSeeSales={canSeeSales} />}
          rowAction={
            offerHere
              ? (r: StockRow) => (
                  <Button type="button" variant="outline" size="sm" className="min-h-11 md:min-h-8" onClick={() => putOnSale([r])}>
                    <TagIcon />
                    {t("notSelling.putOnSale")}
                  </Button>
                )
              : undefined
          }
          selection={
            offerHere
              ? {
                  selected,
                  onChange: (next) => setSelected(new Set(next)),
                  actions: (ids) => (
                    <Button type="button" size="sm" onClick={() => putOnSale(data.rows.filter((r) => ids.includes(r._id)))}>
                      <TagIcon />
                      {t("notSelling.putSelectedOnSale", { count: ids.length })}
                    </Button>
                  ),
                }
              : undefined
          }
          footer={<TablePagination pages={pages} page={table.page} size={table.size} onPage={table.setPage} onSize={table.setSize} sizes={STOCK_SPEC.pageSizes} />}
        />
      </TableBoundary>
      <QuickOfferDialog open={offerFor !== null} onOpenChange={(o) => !o && setOfferFor(null)} rows={offerFor ?? []} currency={data.currency} onDone={() => setSelected(new Set())} />
    </div>
  )
}

/** How long a product has been quiet: 30 days + … 1 year +, each with its count (cumulative). */
function AgeChips({ bands, value, onChange }: { bands: Overview["bands"]; value: string; onChange: (key: string) => void }) {
  const t = useTranslations("Stock")
  return (
    <div role="group" aria-label={t("filters.age")} className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
      {AGE_KEYS.map((k) => (
        <button
          key={k}
          type="button"
          aria-pressed={value === k}
          onClick={() => onChange(value === k ? "" : k)}
          className={cn(
            "focus-ring inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-medium whitespace-nowrap md:min-h-9",
            value === k ? "chip-selected" : "bg-card hover:bg-muted",
          )}
        >
          {t(`age.${k}`)}
          <span className="tabular-nums opacity-70">{bands[k]}</span>
        </button>
      ))}
    </div>
  )
}

/** All / Available / Running low / Sold out / Not selling, each with its count (the "noCount" products are in All only). */
function StatusPills({ counts, value, onChange }: { counts: Overview["counts"]; value: string; onChange: (status: string) => void }) {
  const t = useTranslations("Stock")
  const pills: { key: string; label: string; count: number }[] = [
    { key: "", label: t("filters.all"), count: counts.all },
    ...STOCK_STATUSES.filter((s) => s !== "noCount").map((s) => ({ key: s, label: t(`status.${s}`), count: counts[s] })),
    { key: "notSelling", label: t("status.notSelling"), count: counts.notSelling },
  ]
  return (
    <div role="group" aria-label={t("filters.status")} className="flex flex-wrap gap-1.5">
      {pills.map((p) => (
        <button
          key={p.key}
          type="button"
          aria-pressed={value === p.key}
          onClick={() => onChange(p.key)}
          className={cn(
            "focus-ring inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-sm font-medium whitespace-nowrap md:min-h-9",
            value === p.key ? "chip-selected" : "bg-card hover:bg-muted",
          )}
        >
          {p.label}
          <span className="tabular-nums opacity-70">{p.count}</span>
        </button>
      ))}
    </div>
  )
}

/** Pro: the list as filtered, as a CSV file. Without the feature the button explains the plan. */
function ExportButton({ data, table, locked, onLocked }: { data: Overview; table: TableState; locked: boolean; onLocked: () => void }) {
  const t = useTranslations("Stock")
  const tc = useTranslations("Categories")
  const shop = useQuery(api.shops.myShop, {})
  const locale = useLocale()
  const format = useFormatter()
  if (data.rows.length === 0) return null
  if (!data.canExport) {
    return (
      <Button type="button" variant="outline" aria-expanded={locked} onClick={onLocked}>
        <LockIcon />
        {t("export.button")}
      </Button>
    )
  }
  function download() {
    const rows = data.rows.filter((r) => matchesStock(r, { search: table.search, category: table.filters.category ?? "", status: table.filters.status ?? "", age: table.filters.age ?? "" }))
    const csv = stockCsv(
      rows,
      {
        headers: {
          product: t("columns.product"),
          code: t("csv.code"),
          category: t("csv.category"),
          status: t("columns.status"),
          left: t("columns.left"),
          leftOf: t("csv.leftOf"),
          sold: t("columns.sold"),
          lastSold: t("columns.lastSold"),
          value: t("csv.value", { currency: data.currency }),
        },
        category: (k) => tc(k as "other"),
        status: (s) => t(`status.${s as StockStatus}`),
        day: (ms) => format.dateTime(ms, { dateStyle: "short" }),
        amount: (minor) => (minor / 100).toLocaleString(locale, { useGrouping: false, minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      },
      data.value !== null,
    )
    downloadText(csv, `${shop?.slug ?? "shop"}-${t("csv.name")}.csv`)
  }
  return (
    <Button type="button" variant="outline" onClick={download}>
      <DownloadIcon />
      {t("export.button")}
    </Button>
  )
}
