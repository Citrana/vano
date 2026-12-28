"use client"

import { useTranslations } from "next-intl"
import { StatTile } from "@/components/stats/stat-tile"
import { ChangeLine } from "./change-line"
import type { AnalyticsData, Open } from "./use-analytics"

type Sales = NonNullable<AnalyticsData["sales"]>
type Profit = Open<AnalyticsData["profit"]>

/**
 * The one row of key numbers, each with its change against the previous
 * period: revenue, sales, items, average and (for people who may see cost
 * prices, on a plan with insights) profit with its margin.
 */
export function KeyNumbers({ sales, profit, money, vs }: { sales: Sales; profit: Profit | null; money: (minor: number) => string; vs: string }) {
  const t = useTranslations("Analytics")
  const { summary, changes } = sales
  const compare = (change: NonNullable<typeof changes>[keyof NonNullable<typeof changes>] | null) => (
    <span className="flex flex-col gap-0.5">
      <ChangeLine change={change} />
      {change !== null ? <span className="truncate text-muted-foreground">{vs}</span> : null}
    </span>
  )
  return (
    <dl aria-label={t("cards.label")} className="grid grid-cols-2 gap-2 lg:grid-cols-5">
      <StatTile tone="card" label={t("cards.revenue")} value={money(summary.revenue)} extra={compare(changes?.revenue ?? null)} />
      <StatTile tone="card" label={t("cards.sales")} value={String(summary.count)} extra={compare(changes?.count ?? null)} />
      <StatTile tone="card" label={t("cards.items")} value={String(summary.items)} extra={compare(changes?.items ?? null)} />
      <StatTile tone="card" label={t("cards.average")} value={money(summary.average)} extra={compare(changes?.average ?? null)} />
      {profit ? (
        <StatTile
          tone="card"
          label={t("cards.profit")}
          value={money(profit.profit)}
          extra={
            <span className="flex flex-col gap-0.5">
              <ChangeLine change={profit.change} />
              {profit.margin !== null ? <span className="text-muted-foreground">{t("profit.margin", { percent: profit.margin })}</span> : null}
              {profit.profitUnknown > 0 ? <span className="text-muted-foreground">{t("profit.unknown", { count: profit.profitUnknown })}</span> : null}
            </span>
          }
        />
      ) : null}
    </dl>
  )
}
