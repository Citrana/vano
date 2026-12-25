"use client"

import { LockIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { cn } from "cn"
import type { Currency } from "../../../convex/lib/money"
import { CurrencySwitch } from "@/components/stats/currency-switch"
import type { FunctionReturnType } from "convex/server"
import type { api } from "../../../convex/_generated/api"
import { PERIODS, type Period } from "./period"
import { useSalesInsights } from "./sales-insights"
import { useRecordLabels } from "./use-record-labels"

type Totals = FunctionReturnType<typeof api.salesRecords.listMine>["totals"]

/**
 * The one calm stats row: Sales, Items, Revenue, Discounts from the list,
 * plus Average and Profit when the plan has insights, all for the one
 * period chosen above it (the same days as the list's date filter).
 */
export function SalesSummary({
  totals,
  currency,
  currencies,
  onCurrency,
  timeZone,
  now,
  range,
  period,
  onPeriod,
}: {
  totals: Totals
  currency: Currency
  currencies: readonly Currency[]
  onCurrency: (c: Currency) => void
  timeZone: string
  now: number
  range: { from: string; to: string }
  period: Period | null
  onPeriod: (p: Period) => void
}) {
  const t = useTranslations("SalesRecords")
  const labels = useRecordLabels(currency, timeZone)
  const insights = useSalesInsights(now, range, currency)
  const unlocked = insights !== undefined && !insights.locked ? insights : null
  const stats: { label: string; value: React.ReactNode; extra?: string }[] = [
    { label: t("totals.revenue"), value: labels.money(totals.revenue) },
    { label: t("totals.sales"), value: String(totals.count) },
    { label: t("totals.items"), value: String(totals.items) },
    { label: t("totals.discounts"), value: labels.money(totals.discounts) },
  ]
  if (unlocked) {
    stats.push({ label: t("insights.average"), value: labels.money(unlocked.summary.average) })
    stats.push({
      label: t("insights.profit"),
      value:
        unlocked.profit === null ? <LockIcon className="size-4" aria-label={t("insights.profitHidden")} /> : labels.money(unlocked.profit),
      extra: unlocked.profitUnknown ? t("insights.profitUnknown", { count: unlocked.profitUnknown }) : undefined,
    })
  }
  return (
    <section aria-label={t("totals.label")} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label={t("filters.range")} className="flex flex-wrap gap-1.5">
          {PERIODS.map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={period === p}
              onClick={() => onPeriod(p)}
              className={cn(
                "focus-ring inline-flex min-h-11 items-center rounded-full border px-3 text-sm font-medium whitespace-nowrap md:min-h-9",
                period === p ? "chip-selected" : "bg-card hover:bg-muted",
              )}
            >
              {t(`period.${p}`)}
            </button>
          ))}
        </div>
        <CurrencySwitch currencies={currencies} value={currency} onChange={onCurrency} />
      </div>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:flex lg:flex-wrap lg:gap-x-10">
        {stats.map((s) => (
          <div key={s.label} className="flex min-w-0 flex-col gap-0.5">
            <dt className="text-xs text-muted-foreground">{s.label}</dt>
            <dd className="truncate font-heading text-xl font-bold tracking-tight tabular-nums">{s.value}</dd>
            {s.extra ? <dd className="text-xs text-muted-foreground">{s.extra}</dd> : null}
          </div>
        ))}
      </dl>
    </section>
  )
}
