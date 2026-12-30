"use client"

import { useLocale, useTranslations } from "next-intl"
import { cn } from "cn"
import { bestValueMonths, periodTerms, type BillingPeriod, type PeriodSetting } from "../../../convex/lib/billingPeriods"
import { formatPlanPrice } from "@/features/marketing/pricing/plans"

/**
 * "How long do you want to pay for?": 1 / 3 / 6 / 12 months, only the ones the
 * admin switched on. Each shows the total, the monthly equivalent and what the
 * seller saves; the longest discounted one carries "Best value". Display only:
 * the server prices the period again at checkout.
 */
export function PeriodPicker({
  periods,
  monthlyMinor,
  value,
  onChange,
  disabled,
}: {
  periods: PeriodSetting[]
  monthlyMinor: number
  value: BillingPeriod
  onChange: (months: BillingPeriod) => void
  disabled?: boolean
}) {
  const t = useTranslations("Billing.period")
  const locale = useLocale()
  const best = bestValueMonths(periods)

  return (
    <fieldset className="flex flex-col gap-2" disabled={disabled}>
      <legend className="mb-1 text-sm font-semibold">{t("title")}</legend>
      <div role="radiogroup" aria-label={t("title")} className="grid gap-2 sm:grid-cols-2">
        {periods.map((setting) => {
          const terms = periodTerms(monthlyMinor, setting)
          const selected = value === setting.months
          return (
            <label
              key={setting.months}
              className={cn(
                "focus-within:focus-ring relative flex min-h-16 cursor-pointer flex-col gap-0.5 rounded-lg border bg-card p-3",
                selected && "border-foreground ring-1 ring-foreground",
              )}
            >
              <input
                type="radio"
                name="billing-period"
                className="sr-only"
                checked={selected}
                onChange={() => onChange(setting.months)}
              />
              <span className="flex items-center justify-between gap-2">
                <span className="font-semibold">{t("months", { count: setting.months })}</span>
                {best === setting.months ? (
                  <span className="rounded-sm bg-secondary px-1.5 py-0.5 text-xs font-semibold">{t("bestValue")}</span>
                ) : null}
              </span>
              <span className="tabular-nums">{formatPlanPrice(terms.totalMinor, locale)}</span>
              {setting.months > 1 ? (
                <span className="text-sm text-muted-foreground">
                  {t("perMonth", { price: formatPlanPrice(terms.monthlyEquivalentMinor, locale) })}
                </span>
              ) : null}
              {terms.savedMinor > 0 ? (
                <span className="text-sm font-medium text-success">
                  {t("save", { amount: formatPlanPrice(terms.savedMinor, locale) })}
                </span>
              ) : null}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
