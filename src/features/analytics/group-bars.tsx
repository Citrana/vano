"use client"

import { useTranslations } from "next-intl"
import { Card, CardTitle } from "@/components/ui/card"

/** Horizontal bars (by source, by category): the label and numbers are text; the bar is extra. One hue, `--chart`. */
export function GroupBars({
  title,
  rows,
  label,
  money,
}: {
  title: string
  rows: readonly { key: string; revenue: number; sales: number }[]
  label: (key: string) => string
  money: (minor: number) => string
}) {
  const t = useTranslations("Analytics")
  const shown = rows.filter((r) => r.sales > 0)
  // An empty section is collapsed: nothing to show, nothing drawn.
  if (shown.length === 0) return null
  const max = Math.max(...shown.map((r) => r.revenue), 0)
  return (
    <Card className="gap-4">
      <CardTitle>{title}</CardTitle>
      <ul className="flex flex-col gap-3">
        {shown.map((r) => (
          <li key={r.key} className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="truncate font-medium">{label(r.key)}</span>
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{t("rowLine", { sales: r.sales, revenue: money(r.revenue) })}</span>
            </div>
            <div aria-hidden className="h-2 rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-chart motion-safe:transition-[width] motion-safe:duration-300"
                style={{ width: `${max === 0 ? 0 : Math.max((r.revenue / max) * 100, r.revenue > 0 ? 2 : 0)}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
    </Card>
  )
}
