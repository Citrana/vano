"use client"

import { useQuery } from "convex/react"
import { ChartColumnIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
import { cn } from "cn"
import { api } from "../../../convex/_generated/api"
import type { Category } from "../../../convex/lib/catalog"
import type { Currency } from "../../../convex/lib/money"
import { REPORT_MAX } from "../../../convex/lib/salesRecords/report"
import type { SaleSource } from "../../../convex/lib/salesRecords/validators"
import { localDay, shopTimeZone } from "../../../convex/lib/timeZone"
import { PageTitle } from "@/components/shell/page-title"
import { EmptyState, LoadingState } from "@/components/states/states"
import { CurrencySwitch } from "@/components/stats/currency-switch"
import { buttonVariants } from "@/components/ui/button"
import { PlanLockCard } from "@/features/billing/plan-lock-card"
import { useRecordLabels } from "@/features/sales-records/use-record-labels"
import { useHistoryNow } from "@/features/sales-records/use-history-now"
import { CustomersCard, OffersCard, ReturnsCard, TeamCard, TrafficCard } from "./detail-cards"
import { GroupBars } from "./group-bars"
import { KeyNumbers } from "./key-numbers"
import { AnalyticsLock, type AnalyticsFeature } from "./lock-notes"
import { parsePeriod, periodQuery, type PeriodState } from "./period"
import { PeriodBar, usePeriodLabel } from "./period-bar"
import { BestSellers, LeastSold, UnsoldStock } from "./product-lists"
import { ProductsTable } from "./products-table"
import { SalesChart } from "./sales-chart"
import { open, useAnalytics, type AnalyticsData } from "./use-analytics"

/**
 * The seller's Analytics page (CLAUDE.md "Analytics"): one calm page for a
 * period (Day / Week / Month / Custom, in the address) compared with the
 * previous one: key numbers, sales over time, small lists, the products
 * sold table with its CSV. Every part follows its own permission and plan
 * on the server; a part the plan lacks shows the lock card, a part the
 * role never sees is simply absent, and empty parts are collapsed.
 */
export function AnalyticsPage() {
  const shop = useQuery(api.shops.myShop, {})
  const viewer = useQuery(api.users.viewer, {})
  if (shop === undefined || viewer === undefined) return <LoadingState />
  if (shop === null) return null
  return <Analytics currency={shop.currency} slug={shop.slug} timeZone={shopTimeZone(shop)} canEditProducts={viewer?.permissions.includes("ownProducts.manage") ?? false} />
}

function Analytics({ currency, slug, timeZone, canEditProducts }: { currency: Currency; slug: string; timeZone: string; canEditProducts: boolean }) {
  const t = useTranslations("Analytics")
  const tc = useTranslations("Categories")
  const ts = useTranslations("SalesRecords.sources")
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const now = useHistoryNow()
  const [today] = useState(() => localDay(Date.now(), timeZone))
  const periodLabel = usePeriodLabel()
  // Totals are per currency; null = the shop's current one.
  const [picked, setPicked] = useState<Currency | null>(null)

  const period = parsePeriod(
    { period: params.get("period"), date: params.get("date"), from: params.get("from"), to: params.get("to") },
    today,
  )
  const choose = (next: PeriodState) => {
    const qs = new URLSearchParams(periodQuery(next, today)).toString()
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
  }

  const { data, loading } = useAnalytics({ now, from: period.from, to: period.to, period: period.kind, currency: picked })
  const labels = useRecordLabels(data?.currency ?? currency, timeZone)

  return (
    <div className="flex flex-col gap-5">
      <PageTitle title={t("title")} />
      <PeriodBar state={period} today={today} timeZone={timeZone} onChange={choose} />
      {data ? <CurrencySwitch currencies={data.currencies} value={data.currency} onChange={setPicked} /> : null}
      {data === undefined ? (
        <LoadingState />
      ) : (
        <div className={cn("flex flex-col gap-5 transition-opacity motion-reduce:transition-none", loading && "opacity-60")} aria-busy={loading}>
          <Body
            data={data}
            money={labels.money}
            range={{ from: period.from, to: period.to }}
            vs={data.previous ? t("change.vs", { range: periodLabel({ kind: period.kind, ...data.previous, toDate: false }) }) : ""}
            slug={slug}
            canEditProducts={canEditProducts}
            label={{ category: (k) => tc(k as Category), source: (k) => ts(k as SaleSource) }}
          />
        </div>
      )}
    </div>
  )
}

function Body({
  data,
  money,
  range,
  vs,
  slug,
  canEditProducts,
  label,
}: {
  data: AnalyticsData
  money: (minor: number) => string
  range: { from: string; to: string }
  vs: string
  slug: string
  canEditProducts: boolean
  label: { category: (key: string) => string; source: (key: string) => string }
}) {
  const t = useTranslations("Analytics")
  const { sales } = data
  const trends = open(data.trends)
  const products = open(data.products)
  const profit = open(data.profit)
  const traffic = open(data.traffic)
  const returns = open(data.returns)
  const customers = open(data.customers)
  const team = open(data.team)
  const offers = open(data.offers)
  const hasSales = (sales?.summary.count ?? 0) > 0

  // One lock card per plan feature, where its first locked part would be.
  const shown = new Set<AnalyticsFeature>()
  const lock = (feature: AnalyticsFeature, part: { locked: boolean } | null) => {
    if (!part?.locked || shown.has(feature)) return null
    shown.add(feature)
    return <AnalyticsLock feature={feature} />
  }

  const cards = [
    sales && hasSales ? <GroupBars key="source" title={t("bySource.title")} rows={sales.bySource} label={label.source} money={money} /> : null,
    sales && hasSales ? <GroupBars key="category" title={t("byCategory.title")} rows={sales.byCategory} label={label.category} money={money} /> : null,
    products && hasSales ? <BestSellers key="best" products={products} money={money} range={range} /> : null,
    products && hasSales ? <LeastSold key="least" products={products} money={money} range={range} /> : null,
    data.stock ? <UnsoldStock key="unsold" stock={data.stock} money={money} canEdit={canEditProducts} /> : null,
    traffic ? <TrafficCard key="traffic" traffic={traffic} hasPrevious /> : null,
    returns && hasSales ? <ReturnsCard key="returns" returns={returns} money={money} /> : null,
    offers && hasSales ? <OffersCard key="offers" offers={offers} money={money} /> : null,
    customers && hasSales ? <CustomersCard key="customers" customers={customers} /> : null,
    team && hasSales ? <TeamCard key="team" team={team} money={money} /> : null,
  ].filter(Boolean)

  const lockNodes = (
    [
      ["salesInsights", data.trends],
      ["shopStats", data.traffic],
      ["salesRefunds", data.returns],
      ["offerResults", data.offers],
      ["customerList", data.customers],
      ["salesAttribution", data.team],
    ] as const
  ).flatMap(([feature, part]) => {
    const node = lock(feature, part)
    return node ? [<div key={feature}>{node}</div>] : []
  })

  return (
    <>
      {data.hiddenOlder && data.historyMonths !== null ? (
        <PlanLockCard
          feature="salesInsights"
          title={() => t("history.title")}
          body={`${t("history.body", { count: data.historyMonths })}${data.range === null ? ` ${t("history.allOlder")}` : ""}`}
          action={(plan) => t("history.action", { plan })}
        />
      ) : null}
      {data.truncated ? <p className="text-xs text-muted-foreground">{t("truncated", { count: REPORT_MAX })}</p> : null}

      {sales ? <KeyNumbers sales={sales} profit={profit} money={money} vs={vs} /> : null}
      {sales && !hasSales ? (
        <EmptyState
          icon={<ChartColumnIcon />}
          title={t("empty.title")}
          body={t("empty.body")}
          action={
            <Link href="/dashboard/sales" className={buttonVariants({ variant: "outline" })}>
              {t("empty.action")}
            </Link>
          }
        />
      ) : null}

      {trends && hasSales ? <SalesChart trends={trends} money={money} /> : null}
      {cards.length > 0 ? <div className="grid items-start gap-5 lg:grid-cols-2">{cards}</div> : null}
      {products && hasSales ? <ProductsTable products={products} money={money} currency={data.currency} range={range} shopSlug={slug} /> : null}
      {lockNodes.length > 0 ? <div className="grid items-start gap-5 lg:grid-cols-2">{lockNodes}</div> : null}
    </>
  )
}
