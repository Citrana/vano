"use client"

import { useQuery } from "convex/react"
import { LayersIcon, PlusIcon } from "lucide-react"
import { useFormatter, useLocale, useTranslations } from "next-intl"
import Link from "next/link"
import { api } from "../../../convex/_generated/api"
import { BUNDLES_MAX, bundleStatusAt } from "../../../convex/lib/bundles/rules"
import { formatMoney } from "../../../convex/lib/money"
import { DetailsDrawer } from "@/components/data-table/details-drawer"
import { PageTitle } from "@/components/shell/page-title"
import { EmptyState, LoadingState } from "@/components/states/states"
import { buttonVariants } from "@/components/ui/button"
import { BundleDetails } from "@/features/promotions/promotion-details"
import { PromotionMenu } from "@/features/promotions/promotion-menu"
import { PromotionRow } from "@/features/promotions/promotion-row"
import { StatusFilterPills, useStatusFilter } from "@/features/promotions/status-filter"
import { useOpenPanel } from "@/features/promotions/use-open-panel"
import { SalesLockCard } from "@/features/sales/sales-list"
import { useNow } from "@/features/shop-looks/editor/schedule-fields"

/**
 * The Bundles tab (CLAUDE.md "Bundles"): the list with status, terms, the
 * products in the group and a warning when nobody saves; the same status
 * chips as Offers; an empty state; the "Available on Pro" card without the
 * plan feature (saved bundles stay listed and can be paused or deleted).
 * A row opens the side panel (`?open=`).
 */
export function BundlesList() {
  const t = useTranslations("Bundles")
  const tp = useTranslations("Promotions")
  const locale = useLocale()
  const format = useFormatter()
  const data = useQuery(api.bundles.listMine, {})
  const now = useNow()
  const filter = useStatusFilter()
  const panel = useOpenPanel()

  if (data === undefined) return <LoadingState />
  const locked = !data.entitled
  const full = data.bundles.length >= BUNDLES_MAX
  const withStatus = data.bundles.map((b) => ({ b, status: bundleStatusAt(b, now) }))
  const shown = filter === "all" ? withStatus : withStatus.filter((x) => x.status === filter)

  const newButton =
    locked ? null : full ? (
      <span className="text-xs text-muted-foreground">{t("full")}</span>
    ) : (
      <Link href="/dashboard/promotions/bundles/new" className={buttonVariants()}>
        <PlusIcon /> {t("new")}
      </Link>
    )

  return (
    <div className="flex flex-col gap-5">
      <PageTitle title={t("title")} action={data.bundles.length > 0 ? newButton : null} />
      {locked ? <SalesLockCard hasSales={data.bundles.length > 0} /> : null}
      {data.bundles.length === 0 ? (
        locked ? null : <EmptyState icon={<LayersIcon />} title={t("emptyTitle")} body={t("emptyBody")} action={newButton} />
      ) : (
        <>
          <StatusFilterPills filter={filter} label={t("filterLabel")} />
          {shown.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">{t("emptyFilter")}</p>
          ) : (
            <ul className="flex flex-col divide-y rounded-xl border bg-card">
              {shown.map(({ b, status }) => {
                const paused = b.paused || b.adminPause !== null
                return (
                  <PromotionRow
                    key={b._id}
                    name={b.name}
                    status={status}
                    summary={`${t("terms", { count: b.quantity, price: formatMoney(b.price, data.currency, locale) })} · ${t("productCount", { count: b.products })}`}
                    dates={
                      b.endsAt === null
                        ? t("noEnd")
                        : t("until", { end: format.dateTime(new Date(b.endsAt), { dateStyle: "medium", timeStyle: "short" }) })
                    }
                    openLabel={tp("open", { name: b.name })}
                    onOpen={() => panel.openRow(b._id)}
                    menu={<PromotionMenu item={{ kind: "bundle", id: b._id, name: b.name, status, paused, locked }} />}
                    notes={
                      <>
                        {b.adminPause ? (
                          <p role="note" className="pe-3 pb-1 text-xs text-destructive">
                            {t("adminPaused", { reason: b.adminPause.reason })}
                          </p>
                        ) : null}
                        {b.warning && status !== "ended" ? (
                          <p className="pe-3 pb-1 text-xs text-tag-warning-foreground">{t("notLower", { count: b.quantity })}</p>
                        ) : null}
                        {b.products < b.quantity && status !== "ended" ? (
                          <p className="pe-3 pb-1 text-xs text-tag-warning-foreground">{t("notEnough", { count: b.quantity })}</p>
                        ) : null}
                      </>
                    }
                  />
                )
              })}
            </ul>
          )}
        </>
      )}
      <DetailsDrawer openId={panel.open} onClose={panel.closeRow} title={tp("details.bundleTitle")}>
        {(id) => <BundleDetails id={id} onClose={panel.closeRow} />}
      </DetailsDrawer>
    </div>
  )
}
