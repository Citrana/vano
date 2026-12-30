"use client"

import type { FunctionReturnType } from "convex/server"
import { CheckIcon, CopyIcon } from "lucide-react"
import { useFormatter, useLocale, useTranslations } from "next-intl"
import { useEffect, useState } from "react"
import { api } from "../../../convex/_generated/api"
import { formatMoney } from "../../../convex/lib/money"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import { usePlanName } from "@/features/billing/use-plan-catalog"

type Payment = NonNullable<FunctionReturnType<typeof api.billing.payment>>

/**
 * What the buyer is paying for, from the stored payment (never today's plan
 * config): plan, period, discount, method, dates and the reference. Display
 * only: the server priced it and decides the outcome.
 */
export function CheckoutSummary({ payment }: { payment: Payment }) {
  const t = useTranslations("Checkout")
  const planName = usePlanName()
  const locale = useLocale()
  const format = useFormatter()
  const money = (minor: number) => formatMoney(minor, payment.currency, locale)
  const date = (ms: number) => format.dateTime(new Date(ms), { dateStyle: "long" })

  const total = payment.amountMinor + payment.creditMinor
  const saved = Math.max(0, payment.listMinor - total)
  const perMonth = Math.round(total / payment.periodMonths / 100) * 100

  const rows: { label: string; value: string; strong?: boolean }[] = []
  if (payment.discountPercent > 0) {
    rows.push({ label: t("listPrice"), value: money(payment.listMinor) })
    rows.push({ label: t("discount", { percent: payment.discountPercent }), value: `−${money(saved)}` })
  }
  if (payment.creditMinor > 0) rows.push({ label: t("creditLabel"), value: `−${money(payment.creditMinor)}` })
  rows.push({ label: t("youPay"), value: money(payment.amountMinor), strong: true })
  if (payment.periodMonths > 1) rows.push({ label: t("perMonth"), value: money(perMonth) })
  if (saved > 0) rows.push({ label: t("youSave"), value: money(saved) })
  rows.push({ label: t("added"), value: t("days", { count: payment.periodDays }) })
  if (payment.status === "succeeded" && payment.periodEndAfter !== null) {
    rows.push({ label: t("endsOn"), value: date(payment.periodEndAfter), strong: true })
  } else if (payment.currentPeriodEnd !== null) {
    rows.push({ label: t("currentEnd"), value: date(payment.currentPeriodEnd) })
  }
  if (payment.method !== null) {
    const where = payment.country === null ? "" : `, ${payment.country}`
    rows.push({ label: t("method"), value: `${t(`methods.${payment.method}`)}${where}` })
  }

  return (
    <Card>
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-medium">
          {planName(payment.plan)} · {t("months", { count: payment.periodMonths })}
        </p>
        <p className="font-heading text-xl font-extrabold tabular-nums">
          <span className="sr-only">{t("amount")}: </span>
          {money(payment.amountMinor)}
        </p>
      </div>
      <dl className="flex flex-col divide-y rounded-lg border text-sm">
        {rows.map((row) => (
          <div key={row.label} className="flex items-baseline justify-between gap-3 px-3 py-2">
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd className={row.strong ? "text-right font-semibold" : "text-right"}>{row.value}</dd>
          </div>
        ))}
      </dl>
      {payment.reference !== null ? <Reference value={payment.reference} /> : null}
      {payment.paystackTest ? (
        <p role="note" className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <Badge variant="secondary">{t("testPayment")}</Badge>
          {t("testPaymentHint")}
        </p>
      ) : null}
    </Card>
  )
}

function Reference({ value }: { value: string }) {
  const t = useTranslations("Checkout")
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="text-muted-foreground">{t("reference")}</span>
      <button
        type="button"
        className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-md px-2 font-mono text-xs"
        aria-label={t("copy")}
        onClick={() => {
          void navigator.clipboard?.writeText(value).then(() => setCopied(true), () => undefined)
        }}
      >
        <span className="max-w-[12rem] truncate">{value}</span>
        {copied ? <CheckIcon className="size-4" aria-hidden /> : <CopyIcon className="size-4" aria-hidden />}
        <span className="sr-only" aria-live="polite">
          {copied ? t("copied") : ""}
        </span>
      </button>
    </div>
  )
}

/** "Payment not finished", when it started, and a note when earlier attempts didn't go through. */
export function CheckoutStatusLine({ payment }: { payment: Payment }) {
  const t = useTranslations("Checkout")
  const format = useFormatter()
  const [now] = useState(() => Date.now())
  if (payment.status !== "pending" && payment.status !== "created") return null
  return (
    <div role="status" className="flex flex-col gap-1 rounded-lg bg-secondary p-3 text-sm">
      <p className="font-medium">{t("statusInProgress")}</p>
      <p className="text-muted-foreground">
        {t("startedAgo", { time: format.relativeTime(payment.createdAt, now) })}
      </p>
      {payment.attempts > 0 ? <p className="text-muted-foreground">{t("attemptNote", { count: payment.attempts + 1 })}</p> : null}
    </div>
  )
}
