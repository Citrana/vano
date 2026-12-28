"use client"

import { useTranslations } from "next-intl"
import type { Currency } from "../../../convex/lib/money"
import { cn } from "cn"

/**
 * "Shown in" chips for Sales and Reports once a shop has sales in more than
 * one currency (CLAUDE.md "Money"): totals are per currency, never summed.
 * Renders nothing with a single currency.
 */
export function CurrencySwitch({
  currencies,
  value,
  onChange,
}: {
  currencies: readonly Currency[]
  value: Currency
  onChange: (currency: Currency) => void
}) {
  const t = useTranslations("CurrencyChange")
  const short = useTranslations("CurrencyChange.short")
  if (currencies.length < 2) return null
  return (
    <div role="group" aria-label={t("shownIn")} className="flex flex-wrap items-center gap-2">
      <span className="text-sm text-muted-foreground">{t("shownIn")}</span>
      {currencies.map((c) => (
        <button
          key={c}
          type="button"
          aria-pressed={c === value}
          onClick={() => onChange(c)}
          className={cn(
            "focus-ring inline-flex min-h-11 items-center rounded-full border px-3 text-sm md:min-h-9",
            c === value ? "chip-selected" : "bg-card",
          )}
        >
          {short(c)}
        </button>
      ))}
    </div>
  )
}
