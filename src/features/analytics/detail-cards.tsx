"use client"

import { useTranslations } from "next-intl"
import { change } from "../../../convex/lib/salesRecords/report"
import { StatTile } from "@/components/stats/stat-tile"
import { Card, CardTitle } from "@/components/ui/card"
import { DiscountCodeUses } from "@/features/stats/discount-code-uses"
import { ChangeLine } from "./change-line"
import type { AnalyticsData, Open } from "./use-analytics"

type Money = (minor: number) => string

/** Shop views and WhatsApp taps (UTC days) with their change; taps are never revenue. */
export function TrafficCard({ traffic, hasPrevious }: { traffic: Open<AnalyticsData["traffic"]>; hasPrevious: boolean }) {
  const t = useTranslations("Analytics.traffic")
  const { current, previous } = traffic
  const empty = current.shopViews + current.productViews + current.whatsappClicks + current.qrViews === 0
  const tiles = [
    { key: "shopViews", label: t("views") },
    { key: "productViews", label: t("productViews") },
    { key: "whatsappClicks", label: t("taps") },
    { key: "qrViews", label: t("qrViews") },
  ] as const
  return (
    <>
      <Card className="gap-3">
        <CardTitle>{t("title")}</CardTitle>
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {tiles.map(({ key, label }) => (
            <StatTile
              key={key}
              label={label}
              value={current[key].toLocaleString()}
              extra={hasPrevious ? <ChangeLine change={change(current[key], previous[key])} /> : undefined}
            />
          ))}
        </dl>
        {!empty ? <p className="text-xs text-muted-foreground">{t("note")}</p> : null}
      </Card>
      <DiscountCodeUses codes={traffic.codes} />
    </>
  )
}

export function ReturnsCard({ returns, money }: { returns: Open<AnalyticsData["returns"]>; money: Money }) {
  const t = useTranslations("Analytics.returns")
  if (returns.sales === 0) return null
  return (
    <Card className="gap-3">
      <CardTitle>{t("title")}</CardTitle>
      <dl className="grid grid-cols-2 gap-2">
        <StatTile label={t("amount")} value={money(returns.amount)} />
        <StatTile label={t("title")} value={String(returns.items)} />
      </dl>
      <p className="text-sm text-muted-foreground">{t("line", { items: returns.items, sales: returns.sales })}</p>
    </Card>
  )
}

export function CustomersCard({ customers }: { customers: Open<AnalyticsData["customers"]> }) {
  const t = useTranslations("Analytics.customers")
  if (customers.new + customers.returning + customers.anonymous === 0) return null
  return (
    <Card className="gap-3">
      <CardTitle>{t("title")}</CardTitle>
      <dl className="grid grid-cols-3 gap-2">
        <StatTile label={t("new")} value={String(customers.new)} />
        <StatTile label={t("returning")} value={String(customers.returning)} />
        <StatTile label={t("anonymous")} value={String(customers.anonymous)} />
      </dl>
      <p className="text-xs text-muted-foreground">{t("note")}</p>
    </Card>
  )
}

export function TeamCard({ team, money }: { team: Open<AnalyticsData["team"]>; money: Money }) {
  const t = useTranslations("Analytics")
  if (team.rows.length === 0) return null
  return (
    <Card className="gap-3">
      <CardTitle>{t("team.title")}</CardTitle>
      <ul className="flex flex-col divide-y">
        {team.rows.map((m) => (
          <li key={m.label} className="flex items-center justify-between gap-3 py-2 text-sm">
            <span className="min-w-0 truncate font-medium">{m.label}</span>
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{t("rowLine", { sales: m.sales, revenue: money(m.revenue) })}</span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

/** Revenue from full-price sales, offers and discount codes, and the codes that sold the most. */
export function OffersCard({ offers, money }: { offers: Open<AnalyticsData["offers"]>; money: Money }) {
  const t = useTranslations("Analytics")
  const rows = [
    { key: "full", row: offers.full },
    { key: "sale", row: offers.sale },
    { key: "code", row: offers.code },
  ] as const
  if (rows.every(({ row }) => row.sales === 0)) return null
  return (
    <Card className="gap-3">
      <CardTitle>{t("offers.title")}</CardTitle>
      <ul className="flex flex-col divide-y">
        {rows.map(({ key, row }) => (
          <li key={key} className="flex items-center justify-between gap-3 py-2 text-sm">
            <span className="min-w-0 truncate font-medium">{t(`offers.${key}`)}</span>
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{t("rowLine", { sales: row.sales, revenue: money(row.revenue) })}</span>
          </li>
        ))}
      </ul>
      {offers.codes.length > 0 ? (
        <div className="flex flex-col gap-1">
          <h3 className="text-xs font-medium text-muted-foreground">{t("offers.topCodes")}</h3>
          <ul className="flex flex-col divide-y rounded-lg border">
            {offers.codes.map((c) => (
              <li key={c.code} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span className="min-w-0 truncate font-mono font-medium tracking-wide">{c.code}</span>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{t("rowLine", { sales: c.sales, revenue: money(c.revenue) })}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Card>
  )
}
