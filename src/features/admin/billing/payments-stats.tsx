"use client"

import { useQuery } from "convex/react"
import { AlertTriangleIcon, BanknoteIcon, CalendarClockIcon, CheckCircle2Icon, ClockIcon, PercentIcon, ReceiptIcon, XCircleIcon } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useMemo, useState } from "react"
import { api } from "../../../../convex/_generated/api"
import { formatMoney, type Currency } from "../../../../convex/lib/money"
import type { PaymentMethod } from "../../../../convex/lib/paymentMethods"
import { EmptyState, LoadingState } from "@/components/states/states"
import { CurrencySwitch } from "@/components/stats/currency-switch"
import { StatTile } from "@/components/stats/stat-tile"
import { Switch } from "@/components/ui/switch"
import { cn } from "cn"
import { statsRange, STATS_RANGES, type StatsRange } from "./stats-range"

/** Revenue cards above the Payments table (super admins). Totals come from `admin.billing.stats`, per currency. */
export function PaymentsStats({
  range,
  onRange,
  includeTest,
  onIncludeTest,
  method,
}: {
  range: StatsRange
  onRange: (range: StatsRange) => void
  includeTest: boolean
  onIncludeTest: (on: boolean) => void
  method?: PaymentMethod
}) {
  const t = useTranslations("AdminBilling.stats")
  const locale = useLocale()
  // `now` is taken at mount and on each range pick: queries never read the clock, and a moving value would resubscribe.
  const [now, setNow] = useState(() => Date.now())
  const bounds = useMemo(() => statsRange(range, now), [range, now])
  const data = useQuery(api.admin.billing.stats, { ...bounds, method, includeTest })
  const [picked, setPicked] = useState<Currency | null>(null)

  const currencies = data?.currencies.map((c) => c.currency) ?? []
  const current = data?.currencies.find((c) => c.currency === picked) ?? data?.currencies[0]
  const money = (minor: number) => (current ? formatMoney(minor, current.currency, locale) : "")
  const empty = data !== undefined && (!current || (current.received.count + current.failed.count + current.pending.count === 0 && current.renewals.shops === 0))

  return (
    <section aria-labelledby="payments-stats-title" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="payments-stats-title" className="font-heading text-lg font-bold">
          {t("title")}
        </h2>
        <label className="flex min-h-11 items-center gap-2 text-sm md:min-h-9">
          <Switch checked={includeTest} onCheckedChange={onIncludeTest} />
          {t("includeTest")}
        </label>
      </div>
      <div role="group" aria-label={t("range")} className="flex flex-wrap gap-2">
        {STATS_RANGES.map((r) => (
          <button
            key={r}
            type="button"
            aria-pressed={r === range}
            onClick={() => {
              setNow(Date.now())
              onRange(r)
            }}
            className={cn(
              "focus-ring inline-flex min-h-11 items-center rounded-full border px-3 text-sm md:min-h-9",
              r === range ? "chip-selected" : "bg-card",
            )}
          >
            {t(r)}
          </button>
        ))}
      </div>
      {currencies.length > 1 && current ? (
        <CurrencySwitch currencies={currencies} value={current.currency} onChange={setPicked} />
      ) : null}

      {data === undefined ? (
        <LoadingState />
      ) : empty || !current ? (
        <EmptyState icon={<ReceiptIcon />} title={t("emptyTitle")} body={t("emptyBody")} />
      ) : (
        <>
          <dl className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
            <StatTile tone="card" icon={BanknoteIcon} label={t("received")} value={money(current.received.amountMinor)} extra={t("receivedHint")} />
            <StatTile
              tone="card"
              icon={CheckCircle2Icon}
              label={t("paid")}
              value={current.received.count}
              extra={t("paidShops", { count: current.received.shops })}
            />
            <StatTile
              tone="card"
              icon={XCircleIcon}
              label={t("failed")}
              value={current.failed.count}
              extra={t("failedAmount", { amount: money(current.failed.amountMinor) })}
            />
            <StatTile
              tone="card"
              icon={ClockIcon}
              label={t("pending")}
              value={current.pending.count}
              extra={
                current.pending.stale > 0 ? (
                  <span className="inline-flex items-center gap-1 font-medium text-destructive">
                    <AlertTriangleIcon className="size-3.5" aria-hidden />
                    {t("pendingStale", { count: current.pending.stale })}
                  </span>
                ) : (
                  t("pendingAmount", { amount: money(current.pending.amountMinor) })
                )
              }
            />
            <StatTile
              tone="card"
              icon={CalendarClockIcon}
              label={t("renewals")}
              value={current.renewals.shops}
              extra={t("renewalsHint", { count: current.renewals.shops, amount: money(current.renewals.amountMinor) })}
            />
            <StatTile tone="card" label={t("pro")} value={money(current.byPlan.pro)} />
            <StatTile tone="card" label={t("business")} value={money(current.byPlan.business)} />
            <StatTile
              tone="card"
              icon={PercentIcon}
              label={t("successRate")}
              value={current.successRate === null ? "—" : `${current.successRate}%`}
              extra={`${t("average")}: ${money(current.averageMinor)}`}
            />
          </dl>
          {data.truncated ? <p className="text-xs text-muted-foreground">{t("truncated")}</p> : null}
        </>
      )}
    </section>
  )
}
