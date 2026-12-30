"use client"

import { useMutation } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { ReceiptIcon } from "lucide-react"
import { useFormatter, useLocale, useTranslations } from "next-intl"
import { toast } from "sonner"
import { api } from "../../../convex/_generated/api"
import type { Id } from "../../../convex/_generated/dataModel"
import { formatMoney } from "../../../convex/lib/money"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { useState } from "react"
import { useErrorMessage } from "@/lib/use-error-message"
import { usePlanName } from "@/features/billing/use-plan-catalog"

export type PaymentRow = FunctionReturnType<typeof api.billing.payments>["page"][number]

/** What was paid, when, the reference and the new end date: the receipt and the expanded row show the same lines. */
export function usePaymentDetails(payment: PaymentRow): [string, string][] {
  const t = useTranslations("Billing")
  const planName = usePlanName()
  const format = useFormatter()
  const locale = useLocale()
  const paidAt = new Date(payment.completedAt ?? payment.createdAt)
  return [
    [t("receiptPlan"), planName(payment.plan)],
    [t("receiptPeriod"), t("receiptPeriodValue", { months: payment.periodMonths, days: payment.periodDays })],
    ...(payment.discountPercent > 0
      ? [[t("receiptDiscount", { percent: payment.discountPercent }), `−${formatMoney(payment.listMinor - payment.amountMinor - payment.creditMinor, payment.currency, locale)}`] as [string, string]]
      : []),
    ...(payment.creditMinor > 0 ? [[t("receiptCredit"), `−${formatMoney(payment.creditMinor, payment.currency, locale)}`] as [string, string]] : []),
    [t("receiptAmount"), formatMoney(payment.amountMinor, payment.currency, locale)],
    [t("receiptDate"), format.dateTime(paidAt, { dateStyle: "long", timeStyle: "short" })],
    ...(payment.reference ? [[t("receiptReference"), payment.reference] as [string, string]] : []),
    ...(payment.periodEndAfter !== null
      ? [[t("receiptEnds"), format.dateTime(new Date(payment.periodEndAfter), { dateStyle: "long" })] as [string, string]]
      : []),
    [t("receiptWith"), t(payment.provider === "mock" ? "receiptMethods.mock" : `receiptMethods.${payment.method ?? "any"}`)],
  ]
}

export function PaymentDetailList({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="flex flex-col divide-y rounded-lg border bg-card text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 p-3">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="font-medium break-all">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** A simple receipt for a paid payment. */
export function ReceiptButton({ payment }: { payment: PaymentRow }) {
  const t = useTranslations("Billing")
  const [open, setOpen] = useState(false)
  const rows = usePaymentDetails(payment)
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <ReceiptIcon data-icon="inline-start" />
        {t("receipt")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>{t("receiptTitle")}</DialogTitle>
          <DialogDescription>{t("receiptHint")}</DialogDescription>
          <PaymentDetailList rows={rows} />
        </DialogContent>
      </Dialog>
    </>
  )
}

/** Development only: finishes a pending mock payment (the server re-checks test mode). */
export function TestControls({ paymentId }: { paymentId: Id<"payments"> }) {
  const t = useTranslations("Billing")
  const simulate = useMutation(api.billing.mockSimulate)
  const errorMessage = useErrorMessage()
  const run = (outcome: "succeeded" | "failed") =>
    simulate({ paymentId, outcome }).catch((error) => toast.error(errorMessage(error)))
  return (
    <div className="flex gap-2 sm:basis-full sm:justify-end">
      <Button size="sm" variant="secondary" onClick={() => run("succeeded")}>
        {t("testComplete")}
      </Button>
      <Button size="sm" variant="destructive" onClick={() => run("failed")}>
        {t("testFail")}
      </Button>
    </div>
  )
}
