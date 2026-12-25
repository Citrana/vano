"use client"

import { useFormatter, useTranslations } from "next-intl"
import { useState } from "react"
import { cn } from "cn"
import type { Bar } from "../../../convex/lib/salesRecords/insights"
import { Card, CardTitle } from "@/components/ui/card"

const GROUPS = ["byDay", "byWeek", "byMonth"] as const
type Group = (typeof GROUPS)[number]
const GROUP_KEY = { byDay: "day", byWeek: "week", byMonth: "month" } as const

/**
 * Revenue over the period by day, week or month. Chart rules (CLAUDE.md
 * "UI"): one hue (`--chart`), thin bars with 4px rounded ends on the
 * baseline, a readout on hover / tap, a hidden table with the same
 * numbers, growth only under `motion-safe:`. Days start as the default
 * view; a long period starts by week.
 */
export function SalesChart({
  trends,
  money,
}: {
  trends: { byDay: readonly Bar[]; byWeek: readonly Bar[]; byMonth: readonly Bar[] }
  money: (minor: number) => string
}) {
  const t = useTranslations("Analytics.trends")
  const format = useFormatter()
  const [group, setGroup] = useState<Group>(trends.byDay.length > 62 ? "byWeek" : "byDay")
  const [active, setActive] = useState<number | null>(null)
  const bars = trends[group]
  const max = Math.max(...bars.map((b) => b.revenue), 0)
  const name = (key: string) =>
    group === "byMonth"
      ? format.dateTime(new Date(`${key}-15T12:00:00Z`), { month: "short", year: "numeric", timeZone: "UTC" })
      : format.dateTime(new Date(`${key}T12:00:00Z`), { day: "numeric", month: "short", timeZone: "UTC" })
  const shown = active === null ? null : bars[active]
  const first = bars[0]
  const last = bars[bars.length - 1]

  return (
    <Card className="gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle>{t("title")}</CardTitle>
        <div role="group" aria-label={t("title")} className="inline-flex rounded-lg bg-muted p-0.5">
          {GROUPS.map((g) => (
            <button
              key={g}
              type="button"
              aria-pressed={group === g}
              onClick={() => {
                setGroup(g)
                setActive(null)
              }}
              className={cn(
                "focus-ring min-h-9 rounded-md px-3 text-xs font-medium",
                group === g ? "bg-card ring-1 ring-border" : "text-muted-foreground",
              )}
            >
              {t(GROUP_KEY[g])}
            </button>
          ))}
        </div>
      </div>
      <figure className="flex flex-col gap-2">
        <p className="min-h-5 text-xs text-muted-foreground tabular-nums" aria-hidden>
          {shown ? t("bar", { date: name(shown.key), revenue: money(shown.revenue), sales: shown.sales }) : max > 0 ? money(max) : ""}
        </p>
        <div aria-hidden className="relative h-36 sm:h-44" onPointerLeave={() => setActive(null)}>
          <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-border" />
          <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-border" />
          <div className="absolute inset-0 flex items-end gap-[2px] border-b border-border-strong">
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
        </div>
        {first && last ? (
          <div aria-hidden className="flex justify-between text-xs text-muted-foreground tabular-nums">
            <span>{name(first.key)}</span>
            <span>{name(last.key)}</span>
          </div>
        ) : null}
        <table className="sr-only">
          <caption>{t("caption")}</caption>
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
    </Card>
  )
}
