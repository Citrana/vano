"use client"

import { useQuery } from "convex/react"
import { LockIcon } from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
import { useState } from "react"
import { cn } from "cn"
import { api } from "../../../convex/_generated/api"
import type { Currency } from "../../../convex/lib/money"
import { daysBefore, type Bar } from "../../../convex/lib/salesRecords/insights"
import { localDay } from "../../../convex/lib/timeZone"
import { StatTile } from "@/components/stats/stat-tile"
import { PlanLockCard } from "@/features/billing/plan-lock-card"
import { useRecordLabels } from "./use-record-labels"

const RANGES = [7, 30, 90, 365] as const
const GROUPS = ["byDay", "byWeek", "byMonth"] as const
type Group = (typeof GROUPS)[number]

/**
 * Sales insights on the Sales page (Pro, `salesInsights`): totals by day,
 * week or month, best sellers and profit from cost prices (only for people
 * who may see cost prices). Without the plan: the lock card. Chart rules:
 * one hue, thin bars, a hidden table with the same numbers.
 */
export function SalesInsights({ now, currency, timeZone }: { now: number; currency: Currency; timeZone: string }) {
  const t = useTranslations("SalesRecords.insights")
  const [range, setRange] = useState<(typeof RANGES)[number]>(30)
  const [group, setGroup] = useState<Group>("byDay")
  const to = localDay(now, timeZone)
  const data = useQuery(api.salesInsights.summary, { now, from: daysBefore(to, range - 1), to, currency })
  const labels = useRecordLabels(currency, timeZone)
  if (data === undefined) return null
  if (data.locked) {
    return (
      <PlanLockCard
        feature="salesInsights"
        title={(plan) => t("lockTitle", { plan })}
        body={t("lockBody")}
        action={(plan) => t("lockAction", { plan })}
      />
    )
  }
  return (
    <section aria-labelledby="sales-insights" className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="sales-insights" className="font-heading text-lg font-bold">
          {t("title")}
        </h2>
        <div className="flex flex-wrap gap-1.5">
          {RANGES.map((r) => (
            <Chip key={r} active={range === r} onClick={() => setRange(r)}>
              {t("range", { days: r })}
            </Chip>
          ))}
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <StatTile label={t("revenue")} value={labels.money(data.summary.revenue)} />
        <StatTile label={t("average")} value={labels.money(data.summary.average)} />
        <StatTile label={t("items")} value={String(data.summary.items)} />
        <StatTile
          label={t("profit")}
          value={data.profit === null ? <LockIcon className="size-4" aria-label={t("profitHidden")} /> : labels.money(data.profit)}
          extra={data.profitUnknown ? t("profitUnknown", { count: data.profitUnknown }) : undefined}
        />
      </dl>
      <div className="flex gap-1.5">
        {GROUPS.map((g) => (
          <Chip key={g} active={group === g} onClick={() => setGroup(g)}>
            {t(`group.${g}`)}
          </Chip>
        ))}
      </div>
      <TrendBars bars={data[group]} group={group} money={labels.money} caption={t("chartCaption")} empty={t("empty")} />
      {data.topByRevenue.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">{t("best")}</h3>
          <ol className="flex flex-col divide-y rounded-lg border">
            {data.topByRevenue.map((p) => (
              <li key={p.productId} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span className="min-w-0 truncate font-medium">{p.name}</span>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  {t("bestLine", { items: p.items, revenue: labels.money(p.revenue) })}
                </span>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
      {data.truncated ? <p className="text-xs text-muted-foreground">{t("truncated")}</p> : null}
    </section>
  )
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "h-8 rounded-full border px-3 text-sm font-medium whitespace-nowrap focus-ring",
        active ? "chip-selected" : "bg-card hover:bg-muted",
      )}
    >
      {children}
    </button>
  )
}

/** Revenue per day / week / month: thin bars on one hue, readout on hover, hidden table with the numbers. */
function TrendBars({
  bars,
  group,
  money,
  caption,
  empty,
}: {
  bars: readonly Bar[]
  group: Group
  money: (minor: number) => string
  caption: string
  empty: string
}) {
  const format = useFormatter()
  const [active, setActive] = useState<number | null>(null)
  if (bars.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>
  const max = Math.max(...bars.map((b) => b.revenue), 0)
  const name = (key: string) =>
    group === "byMonth"
      ? format.dateTime(new Date(`${key}-15T12:00:00Z`), { month: "short", year: "numeric", timeZone: "UTC" })
      : format.dateTime(new Date(`${key}T12:00:00Z`), { day: "numeric", month: "short", timeZone: "UTC" })
  const shown = active === null ? null : bars[active]
  return (
    <figure className="flex flex-col gap-2">
      <p className="min-h-5 text-xs text-muted-foreground tabular-nums" aria-hidden>
        {shown ? `${name(shown.key)} · ${money(shown.revenue)}` : money(max)}
      </p>
      <div aria-hidden className="flex h-32 items-end gap-[2px] border-b border-border-strong" onPointerLeave={() => setActive(null)}>
        {bars.map((b, i) => (
          <div key={b.key} className="flex h-full min-w-0 flex-1 items-end" onPointerEnter={() => setActive(i)} onPointerDown={() => setActive(i)}>
            <div
              className={cn(
                "w-full rounded-t-[4px] bg-chart motion-safe:transition-[height] motion-safe:duration-300",
                active !== null && active !== i && "opacity-50",
              )}
              style={{ height: `${max === 0 ? 0 : Math.max((b.revenue / max) * 100, b.revenue > 0 ? 2 : 0)}%` }}
            />
          </div>
        ))}
      </div>
      <table className="sr-only">
        <caption>{caption}</caption>
        <tbody>
          {bars.map((b) => (
            <tr key={b.key}>
              <th scope="row">{name(b.key)}</th>
              <td>{money(b.revenue)}</td>
              <td>{b.sales}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}
