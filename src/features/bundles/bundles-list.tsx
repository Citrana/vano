"use client"

import { useQuery } from "convex/react"
import { LayersIcon, PlusIcon } from "lucide-react"
import { useFormatter, useLocale, useTranslations } from "next-intl"
import Link from "next/link"
import { api } from "../../../convex/_generated/api"
import { BUNDLES_MAX, bundleStatusAt } from "../../../convex/lib/bundles/rules"
import { formatMoney } from "../../../convex/lib/money"
import { PageTitle } from "@/components/shell/page-title"
import { EmptyState, LoadingState } from "@/components/states/states"
import { buttonVariants } from "@/components/ui/button"
import { BundleDetails } from "@/features/promotions/promotion-details"
import { PromotionsTable } from "@/features/promotions/promotions-table"
import type { PromotionListRow } from "@/features/promotions/table-spec"
import { SalesLockCard } from "@/features/sales/sales-list"
import { useNow } from "@/features/shop-looks/editor/schedule-fields"

/**
 * The Bundles tab (CLAUDE.md "Bundles"): the same table as Offers (search,
 * status filter, "View details" and ⋯ per row) with the terms and the
 * products in the group; an empty state; the "Available on Pro" card without the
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

  if (data === undefined) return <LoadingState />
  const locked = !data.entitled
  const full = data.bundles.length >= BUNDLES_MAX
  const rows: PromotionListRow[] = data.bundles.map((b) => ({
    id: b._id,
    name: b.name,
    status: bundleStatusAt(b, now),
    terms: t("terms", { count: b.quantity, price: formatMoney(b.price, data.currency, locale) }),
    products: b.products,
    dates:
      b.endsAt === null
        ? t("noEnd")
        : t("until", { end: format.dateTime(new Date(b.endsAt), { dateStyle: "medium", timeStyle: "short" }) }),
    paused: b.paused || b.adminPause !== null,
  }))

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
        <PromotionsTable
          kind="bundle"
          rows={rows}
          locked={locked}
          termsHeader={tp("columns.bundle")}
          label={t("title")}
          emptyIcon={<LayersIcon />}
          drawerTitle={tp("details.bundleTitle")}
          details={(id, close) => <BundleDetails id={id} onClose={close} />}
        />
      )}
    </div>
  )
}
