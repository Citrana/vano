import { ArrowUpIcon } from "lucide-react"
import { getLocale, getTranslations } from "next-intl/server"
import { formatMoney } from "../../../../convex/lib/money"
import { DEMO_CURRENCY } from "@/features/marketing/demo/demo-shop"

const BARS = [3, 5, 2, 6, 4, 8, 5, 9, 6, 7, 10, 8]

/** Mock of the Analytics page: key numbers with their change and a sales chart (sample numbers, hidden from screen readers). */
export async function AnalyticsMock() {
  const t = await getTranslations("Features")
  const locale = await getLocale()
  const max = Math.max(...BARS)
  const tiles = [
    { label: t("analyticsRevenue"), value: formatMoney(184_000, DEMO_CURRENCY, locale), change: "20%" },
    { label: t("analyticsSales"), value: "42", change: "12%" },
  ]
  return (
    <div aria-hidden className="mx-auto w-full max-w-md overflow-hidden rounded-xl border bg-card shadow-float select-none">
      <div className="grid grid-cols-2 gap-3 border-b bg-background p-4">
        {tiles.map(({ label, value, change }) => (
          <div key={label} className="flex flex-col gap-1 rounded-lg border bg-card p-3">
            <span className="text-xs font-medium text-muted-foreground">{label}</span>
            <span className="truncate font-heading text-xl font-extrabold tabular-nums">{value}</span>
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <ArrowUpIcon className="size-3" />
              {t("analyticsUp", { percent: change })}
            </span>
          </div>
        ))}
      </div>
      <div className="flex h-32 items-end gap-[3px] px-4 pt-4 pb-4">
        {BARS.map((v, i) => (
          <div key={i} className="flex-1 rounded-t-[4px] bg-chart" style={{ height: `${(v / max) * 100}%` }} />
        ))}
      </div>
      <p className="border-t px-4 py-2 text-right text-[11px] text-muted-foreground">{t("mockSample")}</p>
    </div>
  )
}
