"use client"

import { useQuery } from "convex/react"
import { PlusIcon, TagIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import Link from "next/link"
import { api } from "../../../convex/_generated/api"
import { saleStatusAt } from "../../../convex/lib/sales/active"
import { SALES_MAX } from "../../../convex/lib/sales/rules"
import { DetailsDrawer } from "@/components/data-table/details-drawer"
import { PageTitle } from "@/components/shell/page-title"
import { EmptyState, LoadingState } from "@/components/states/states"
import { buttonVariants } from "@/components/ui/button"
import { PlanLockCard } from "@/features/billing/plan-lock-card"
import { OfferDetails } from "@/features/promotions/promotion-details"
import { PromotionMenu } from "@/features/promotions/promotion-menu"
import { PromotionRow } from "@/features/promotions/promotion-row"
import { StatusFilterPills, useStatusFilter } from "@/features/promotions/status-filter"
import { useOpenPanel } from "@/features/promotions/use-open-panel"
import { useNow } from "@/features/shop-looks/editor/schedule-fields"
import { useSaleLabels } from "./use-sale-labels"

/** "Available on Pro" + upgrade, for a shop whose plan has no sales. */
export function SalesLockCard({ hasSales }: { hasSales: boolean }) {
  const t = useTranslations("Sales.lock")
  return (
    <PlanLockCard
      feature="salesPromotions"
      title={(plan) => t("title", { plan })}
      body={hasSales ? t("bodyKept") : t("body")}
      action={(plan) => t("action", { plan })}
    />
  )
}

/**
 * The Offers tab (CLAUDE.md "Sales"): status filter chips (in the address,
 * `?status=`), the compact list, an empty state and, without the plan
 * feature, the "Available on Pro" card (saved sales stay listed; they can
 * be paused or deleted). A row opens the side panel (`?open=`).
 */
export function SalesList() {
  const t = useTranslations("Sales")
  const tp = useTranslations("Promotions")
  const data = useQuery(api.sales.listMine, {})
  const now = useNow()
  const filter = useStatusFilter()
  const panel = useOpenPanel()
  const labels = useSaleLabels(data?.currency ?? "USD")

  if (data === undefined) return <LoadingState />
  const locked = !data.entitled
  const full = data.sales.length >= SALES_MAX
  const shown = filter === "all" ? data.sales : data.sales.filter((s) => saleStatusAt(s, now) === filter)

  const newButton = locked ? null : full ? (
    <span className="text-xs text-muted-foreground">{t("full")}</span>
  ) : (
    <Link href="/dashboard/promotions/offers/new" className={buttonVariants()}>
      <PlusIcon />
      {t("new")}
    </Link>
  )

  return (
    <div className="flex flex-col gap-5">
      <PageTitle title={t("title")} action={data.sales.length > 0 ? newButton : null} />
      {locked ? <SalesLockCard hasSales={data.sales.length > 0} /> : null}
      {data.sales.length === 0 ? (
        locked ? null : <EmptyState icon={<TagIcon />} title={t("emptyTitle")} body={t("emptyBody")} action={newButton} />
      ) : (
        <>
          <StatusFilterPills filter={filter} label={t("filterLabel")} />
          {shown.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">{t("emptyFilter")}</p>
          ) : (
            <ul className="flex flex-col divide-y rounded-xl border bg-card">
              {shown.map((sale) => {
                const status = saleStatusAt(sale, now)
                const paused = sale.paused || sale.adminPause !== null
                return (
                  <PromotionRow
                    key={sale._id}
                    name={sale.name}
                    status={status}
                    summary={`${labels.discount(sale.discount)} · ${t("productCount", { count: sale.products })}`}
                    dates={labels.dates(sale.startsAt, sale.endsAt)}
                    openLabel={tp("open", { name: sale.name })}
                    onOpen={() => panel.openRow(sale._id)}
                    menu={<PromotionMenu item={{ kind: "offer", id: sale._id, name: sale.name, status, paused, locked }} />}
                    notes={
                      <>
                        {sale.adminPause ? (
                          <p role="note" className="pe-3 pb-1 text-xs text-destructive">
                            {t("adminPaused", { reason: sale.adminPause.reason })}
                          </p>
                        ) : null}
                        {sale.overlaps > 0 && status !== "ended" ? (
                          <p className="pe-3 pb-1 text-xs text-muted-foreground">{t("overlapRow", { count: sale.overlaps })}</p>
                        ) : null}
                        {sale.products === 0 ? <p className="pe-3 pb-1 text-xs text-tag-warning-foreground">{t("noProductsRow")}</p> : null}
                      </>
                    }
                  />
                )
              })}
            </ul>
          )}
        </>
      )}
      <DetailsDrawer openId={panel.open} onClose={panel.closeRow} title={tp("details.offerTitle")}>
        {(id) => <OfferDetails id={id} onClose={panel.closeRow} />}
      </DetailsDrawer>
    </div>
  )
}
