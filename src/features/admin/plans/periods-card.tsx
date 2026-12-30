"use client"

import { useMutation } from "convex/react"
import { useLocale, useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"
import { api } from "../../../../convex/_generated/api"
import {
  MAX_DISCOUNT_PERCENT,
  periodTerms,
  periodsProblem,
  type PeriodSetting,
} from "../../../../convex/lib/billingPeriods"
import { formatPlanPrice, type PaidPlanId } from "../../../../convex/lib/plans"
import { Button } from "@/components/ui/button"
import { Card, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { usePlanName } from "@/features/billing/use-plan-catalog"
import { useErrorMessage } from "@/lib/use-error-message"

const PAID: PaidPlanId[] = ["pro", "business"]

type Row = { months: PeriodSetting["months"]; discount: string; enabled: boolean }

const toRows = (periods: PeriodSetting[]): Row[] =>
  periods.map((p) => ({ months: p.months, discount: String(p.discountPercent), enabled: p.enabled }))

/** Text → a whole percent, or NaN (refused by the shared rules). */
const percentOf = (text: string) => (/^\d{1,3}$/.test(text.trim()) ? Number(text) : Number.NaN)

const toSettings = (rows: Row[]): PeriodSetting[] =>
  rows.map((r) => ({ months: r.months, discountPercent: percentOf(r.discount), enabled: r.enabled }))

/**
 * Billing periods (one table): 1 / 3 / 6 / 12 months, a percent discount and
 * on / off for each, for Pro and Business. A live preview shows what each plan
 * would cost with the values typed here (the same `periodTerms` the server
 * uses at checkout). Saves with the config version it was opened on.
 */
export function PeriodsCard({
  periods,
  monthly,
  version,
}: {
  periods: PeriodSetting[]
  monthly: Record<PaidPlanId, number | null>
  version: number
}) {
  const t = useTranslations("AdminPlans.periods")
  const tc = useTranslations("Common")
  const locale = useLocale()
  const planName = usePlanName()
  const save = useMutation(api.admin.plans.updatePeriods)
  const errorMessage = useErrorMessage()
  const [rows, setRows] = useState<Row[]>(() => toRows(periods))
  const [base, setBase] = useState(version)
  const [saving, setSaving] = useState(false)
  const saved = JSON.stringify(toRows(periods))
  const dirty = JSON.stringify(rows) !== saved
  // Follow another admin's save while nothing is being edited here.
  if (!dirty && base !== version) {
    setBase(version)
    setRows(toRows(periods))
  }
  const settings = toSettings(rows)
  const problem = periodsProblem(settings)

  const update = (months: number, patch: Partial<Row>) =>
    setRows((list) => list.map((r) => (r.months === months ? { ...r, ...patch } : r)))

  async function submit() {
    if (problem !== null) return
    setSaving(true)
    try {
      await save({ expectedVersion: base, periods: settings })
      toast.success(t("saved"))
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card aria-labelledby="periods-title">
      <CardTitle id="periods-title">{t("title")}</CardTitle>
      <p className="text-sm text-muted-foreground">{t("help", { max: MAX_DISCOUNT_PERCENT })}</p>
      <div className="flex flex-col gap-3">
        {rows.map((row) => {
          const locked = row.months === 1
          const invalid = problem === `discount:${row.months}`
          const pct = percentOf(row.discount)
          return (
            <div key={row.months} className="flex flex-col gap-2 rounded-lg border p-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="font-medium">{t("months", { count: row.months })}</span>
                <label className="flex items-center gap-2 text-sm">
                  {t("on")}
                  <Switch
                    checked={row.enabled}
                    disabled={locked}
                    onCheckedChange={(on) => update(row.months, { enabled: on })}
                  />
                </label>
                <label className="flex items-center gap-2 text-sm">
                  {t("discount")}
                  <Input
                    className="w-20"
                    inputMode="numeric"
                    aria-invalid={invalid}
                    disabled={locked}
                    value={row.discount}
                    onChange={(e) => update(row.months, { discount: e.target.value })}
                  />
                  %
                </label>
              </div>
              {invalid ? <p className="text-sm text-destructive">{t("invalid", { max: MAX_DISCOUNT_PERCENT })}</p> : null}
              <ul className="grid gap-1 text-sm text-muted-foreground sm:grid-cols-2">
                {PAID.map((plan) => {
                  const price = monthly[plan]
                  if (price === null || price <= 0 || Number.isNaN(pct) || invalid) return null
                  const terms = periodTerms(price, { months: row.months, discountPercent: pct })
                  return (
                    <li key={plan}>
                      <span className="font-medium text-foreground">{planName(plan)}</span>{" "}
                      {t("preview", {
                        total: formatPlanPrice(terms.totalMinor, locale),
                        monthly: formatPlanPrice(terms.monthlyEquivalentMinor, locale),
                        saved: formatPlanPrice(terms.savedMinor, locale),
                      })}
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        })}
      </div>
      <div className="flex justify-end">
        <Button type="button" variant="outline" disabled={!dirty || saving || problem !== null} onClick={submit}>
          {saving ? tc("saving") : tc("save")}
        </Button>
      </div>
    </Card>
  )
}
