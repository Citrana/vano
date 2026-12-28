"use client"

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
import { cn } from "cn"
import { DateRangeFilter } from "@/components/data-table/date-range-filter"
import { Button } from "@/components/ui/button"
import { PERIOD_KINDS, customAt, periodAt, stepPeriod, type PeriodKind, type PeriodState } from "./period"

const noon = (day: string) => new Date(`${day}T12:00:00Z`)

/** "December 2026", "Dec 21 – 27", "Dec 25" or "Nov 10 – Nov 20", in the viewer's language (days are the shop's). */
export function usePeriodLabel() {
  const format = useFormatter()
  const t = useTranslations("Analytics.period")
  return (state: Pick<PeriodState, "kind" | "from" | "to" | "toDate">, { toDate = false }: { toDate?: boolean } = {}) => {
    const opts = { timeZone: "UTC" } as const
    let label: string
    if (state.kind === "month") label = format.dateTime(noon(state.from), { ...opts, month: "long", year: "numeric" })
    else if (state.from === state.to) label = format.dateTime(noon(state.from), { ...opts, day: "numeric", month: "short", year: "numeric" })
    else label = format.dateTimeRange(noon(state.from), noon(state.to), { ...opts, day: "numeric", month: "short", year: "numeric" })
    return toDate && state.toDate ? t("toDate", { range: label }) : label
  }
}

/**
 * The period picker: Day / Week / Month / Custom chips, previous / next
 * arrows (Day, Week, Month) or a date range (Custom). Every choice is
 * reported as a new `PeriodState`; the page keeps it in the address.
 */
export function PeriodBar({ state, today, timeZone, onChange }: { state: PeriodState; today: string; timeZone: string; onChange: (next: PeriodState) => void }) {
  const t = useTranslations("Analytics.period")
  const label = usePeriodLabel()
  const prev = stepPeriod(state, -1, today)
  const next = stepPeriod(state, 1, today)
  const pick = (kind: PeriodKind) => {
    if (kind === "custom") onChange({ ...state, kind: "custom", toDate: false })
    else onChange(periodAt(kind, state.kind === "custom" ? state.to : state.anchor, today))
  }
  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label={t("label")} className="inline-flex w-fit max-w-full rounded-lg border bg-card p-0.5">
        {PERIOD_KINDS.map((kind) => (
          <button
            key={kind}
            type="button"
            aria-pressed={state.kind === kind}
            onClick={() => pick(kind)}
            className={cn(
              "focus-ring min-h-11 rounded-md px-3 text-sm font-medium whitespace-nowrap md:min-h-9",
              state.kind === kind ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t(kind)}
          </button>
        ))}
      </div>
      {state.kind === "custom" ? (
        <div className="sm:max-w-72">
          <DateRangeFilter
            label={t("dates")}
            from={state.from}
            to={state.to}
            timeZone={timeZone}
            onChange={(from, to) => (from && to ? onChange(customAt(from, to, today)) : undefined)}
          />
        </div>
      ) : (
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" aria-label={t("previous")} disabled={prev === null} onClick={() => prev && onChange(prev)}>
            <ChevronLeftIcon />
          </Button>
          <p aria-live="polite" className="min-w-0 flex-1 px-2 text-center text-sm font-medium sm:flex-none sm:text-left">
            {label(state, { toDate: true })}
          </p>
          <Button variant="outline" size="icon" aria-label={t("next")} disabled={next === null} onClick={() => next && onChange(next)}>
            <ChevronRightIcon />
          </Button>
        </div>
      )}
    </div>
  )
}
