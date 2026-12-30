"use client"

import { useMutation, useQuery } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import {
  CheckCircle2Icon,
  ClockIcon,
  FlaskConicalIcon,
  ReceiptIcon,
  SmartphoneIcon,
  XCircleIcon,
} from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { toast } from "sonner"
import { api } from "../../../convex/_generated/api"
import { isPaidPlan } from "../../../convex/lib/plans"
import { EmptyState, LoadingState } from "@/components/states/states"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { useErrorMessage } from "@/lib/use-error-message"
import { CheckoutStatusLine, CheckoutSummary } from "./checkout-summary"
import { TestControls } from "./payment-history"
import { usePlanName } from "@/features/billing/use-plan-catalog"

type Payment = NonNullable<FunctionReturnType<typeof api.billing.payment>>

const backLink = buttonVariants({ variant: "outline", className: "w-full sm:w-auto" })

/**
 * The checkout screen. It follows the payment live: the outcome is decided
 * on the server (provider result), never here. With the mock provider it
 * shows the test checkout; a real provider's `next` step (phone prompt,
 * hosted page) gets its own screen.
 */
export function CheckoutView({ paymentId }: { paymentId: string }) {
  const t = useTranslations("Checkout")
  const payment = useQuery(api.billing.payment, { paymentId })
  const params = useSearchParams()
  // Paystack sends the buyer back with ?reference=…&trxref=…
  const returned = params.has("reference") || params.has("trxref")
  usePaystackFlow(payment ?? null, returned)
  const router = useRouter()
  const succeeded = payment?.status === "succeeded"
  // Back from the provider and paid: show the new payment in the history.
  useEffect(() => {
    if (returned && succeeded) router.replace("/dashboard/plan/history")
  }, [returned, succeeded, router])

  if (payment === undefined) return <LoadingState />
  if (payment === null) {
    return (
      <EmptyState
        icon={<ReceiptIcon />}
        title={t("notFoundTitle")}
        body={t("notFoundBody")}
        action={
          <Link href="/dashboard/plan" className={backLink}>
            {t("backToBilling")}
          </Link>
        }
      />
    )
  }
  return (
    <div className="flex flex-col gap-4">
      <CheckoutStatusLine payment={payment} />
      <CheckoutSummary payment={payment} />
      <Step payment={payment} returned={returned} />
    </div>
  )
}

function Step({ payment, returned }: { payment: Payment; returned: boolean }) {
  const t = useTranslations("Checkout")
  const planName = usePlanName()
  const format = useFormatter()

  switch (payment.status) {
    case "created":
      return <LoadingState />
    case "succeeded":
      return (
        <Result
          icon={<CheckCircle2Icon className="text-success" />}
          title={t("successTitle")}
          body={
            payment.periodEndAfter === null
              ? null
              : t("successBody", {
                  plan: planName(payment.plan),
                  date: format.dateTime(new Date(payment.periodEndAfter), { dateStyle: "long" }),
                })
          }
          action={
            <Link href="/dashboard/plan/history" className={buttonVariants({ className: "w-full sm:w-auto" })}>
              {t("viewHistory")}
            </Link>
          }
        />
      )
    case "failed":
      return (
        <Result
          icon={<XCircleIcon className="text-destructive" />}
          title={t("failedTitle")}
          body={t("failedBody")}
          action={<RetryActions plan={payment.plan} country={payment.country} method={payment.method} />}
        />
      )
    case "cancelled":
    case "expired":
      return (
        <Result
          icon={<XCircleIcon className="text-muted-foreground" />}
          title={payment.status === "cancelled" ? t("cancelledTitle") : t("expiredTitle")}
          body={payment.status === "cancelled" ? t("cancelledBody") : t("expiredBody")}
          action={
            <Link href="/dashboard/plan" className={backLink}>
              {t("backToBilling")}
            </Link>
          }
        />
      )
    case "pending":
      return <PendingStep payment={payment} returned={returned} />
  }
}

function PendingStep({ payment, returned }: { payment: Payment; returned: boolean }) {
  const t = useTranslations("Checkout")
  const next = payment.next

  // Back from Paystack: the result is being confirmed, not "continue to payment".
  if (returned && payment.provider === "paystack") {
    return (
      <Result
        icon={<ClockIcon className="text-muted-foreground" />}
        title={t("pendingTitle")}
        body={t("checking")}
        action={
          <Link href="/dashboard/plan" className={backLink}>
            {t("backToBilling")}
          </Link>
        }
      />
    )
  }

  if (payment.pendingReportedAt !== null) {
    return (
      <Result
        icon={<ClockIcon className="text-muted-foreground" />}
        title={t("pendingTitle")}
        body={t("pendingBody")}
        action={
          <div className="flex w-full flex-col items-center gap-3">
            {payment.testMode && payment.provider === "mock" ? (
              <div className="flex flex-col items-center gap-2">
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{t("testControls")}</p>
                <TestControls paymentId={payment._id} />
              </div>
            ) : null}
            <Link href="/dashboard/plan" className={backLink}>
              {t("backToBilling")}
            </Link>
          </div>
        }
      />
    )
  }
  if (next?.kind === "mockCheckout") {
    return payment.testMode ? (
      <MockCheckout payment={payment} />
    ) : (
      <Result
        icon={<FlaskConicalIcon className="text-muted-foreground" />}
        title={t("unavailableTitle")}
        body={t("unavailableBody")}
        action={<CancelButton payment={payment} />}
      />
    )
  }
  if (next?.kind === "redirect") {
    return (
      <Result
        icon={<ReceiptIcon className="text-muted-foreground" />}
        title={t("redirectTitle")}
        body={payment.method === "mpesa" ? t("nextStepsMpesa") : t("nextSteps")}
        action={
          <div className="flex w-full flex-col items-center gap-2">
            <a href={next.url} className={buttonVariants({ className: "w-full sm:w-auto" })}>
              {t("redirectAction")}
            </a>
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
              <RestartButton payment={payment} />
              <Link href="/dashboard/plan" className={backLink}>
                {t("changePlan")}
              </Link>
            </div>
          </div>
        }
      />
    )
  }
  return (
    <Result
      icon={<SmartphoneIcon className="text-muted-foreground" />}
      title={t("phoneTitle")}
      body={t("phoneBody")}
      action={<CancelButton payment={payment} />}
    />
  )
}

/**
 * The Paystack hosted checkout, from our side:
 * - a fresh payment sends the buyer to Paystack once (a flag per payment, so
 *   the browser's Back button doesn't bounce them forward again);
 * - on return, and while the result is still pending, the server is asked
 *   for the real result (`confirmReturn`) so the screen doesn't depend on
 *   the webhook's timing. The server decides; nothing here changes a plan.
 */
function usePaystackFlow(payment: Payment | null, returned: boolean) {
  const confirm = useMutation(api.billing.confirmReturn)
  const polls = useRef(0)
  const id = payment?._id
  const status = payment?.status
  const isPaystack = payment?.provider === "paystack"
  const redirectUrl = payment?.next?.kind === "redirect" ? payment.next.url : null

  useEffect(() => {
    if (!id || !isPaystack || status === "succeeded" || !returned) return
    const ask = () => void confirm({ paymentId: id }).catch(() => undefined)
    ask()
    const timer = setInterval(() => {
      polls.current += 1
      if (polls.current > 24) clearInterval(timer)
      else ask()
    }, 5000)
    return () => clearInterval(timer)
  }, [id, isPaystack, status, returned, confirm])

  useEffect(() => {
    if (!id || !isPaystack || returned || status !== "pending" || !redirectUrl) return
    const key = `vano.paystackRedirected.${id}`
    try {
      if (sessionStorage.getItem(key)) return
      sessionStorage.setItem(key, "1")
    } catch {
      return
    }
    window.location.assign(redirectUrl)
  }, [id, isPaystack, returned, status, redirectUrl])
}

/** Development-only test checkout: the seller plays the payment provider. */
function MockCheckout({ payment }: { payment: Payment }) {
  const t = useTranslations("Checkout")
  const simulate = useMutation(api.billing.mockSimulate)
  const errorMessage = useErrorMessage()
  const [busy, setBusy] = useState(false)

  async function run(outcome: "succeeded" | "failed" | "pending") {
    setBusy(true)
    try {
      await simulate({ paymentId: payment._id, outcome })
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="border-dashed">
      <div role="note" className="flex items-start gap-3 rounded-lg bg-secondary p-3">
        <FlaskConicalIcon className="mt-0.5 size-5 shrink-0" aria-hidden />
        <div className="flex flex-col gap-0.5">
          <p className="font-heading text-base font-bold uppercase tracking-wide">{t("testMode")}</p>
          <p className="text-muted-foreground">{t("testModeBody")}</p>
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <Button disabled={busy} onClick={() => run("succeeded")}>
          {t("simulateSuccess")}
        </Button>
        <Button variant="destructive" disabled={busy} onClick={() => run("failed")}>
          {t("simulateFailure")}
        </Button>
        <Button variant="secondary" disabled={busy} onClick={() => run("pending")}>
          {t("simulatePending")}
        </Button>
        <CancelButton payment={payment} disabled={busy} />
      </div>
    </Card>
  )
}

/** "Start over": closes this payment and opens a fresh one with the same choices (priced again on the server). */
function RestartButton({ payment }: { payment: Payment }) {
  const t = useTranslations("Checkout")
  const restart = useMutation(api.billing.restartCheckout)
  const router = useRouter()
  const errorMessage = useErrorMessage()
  const [busy, setBusy] = useState(false)
  return (
    <Button
      variant="outline"
      className="w-full sm:w-auto"
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        try {
          const id = await restart({ paymentId: payment._id })
          router.replace(`/dashboard/plan/checkout/${id}`)
        } catch (error) {
          toast.error(errorMessage(error))
          setBusy(false)
        }
      }}
    >
      {t("startOver")}
    </Button>
  )
}

function CancelButton({ payment, disabled = false }: { payment: Payment; disabled?: boolean }) {
  const t = useTranslations("Checkout")
  const cancel = useMutation(api.billing.cancelCheckout)
  const router = useRouter()
  const errorMessage = useErrorMessage()
  return (
    <Button
      variant="outline"
      disabled={disabled}
      onClick={async () => {
        try {
          await cancel({ paymentId: payment._id })
          router.push("/dashboard/plan")
        } catch (error) {
          toast.error(errorMessage(error))
        }
      }}
    >
      {t("cancel")}
    </Button>
  )
}

function RetryActions({
  plan,
  country,
  method,
}: {
  plan: Payment["plan"]
  country: Payment["country"]
  method: Payment["method"]
}) {
  const t = useTranslations("Checkout")
  const startCheckout = useMutation(api.billing.startCheckout)
  const router = useRouter()
  const errorMessage = useErrorMessage()
  const [busy, setBusy] = useState(false)
  return (
    <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
      {isPaidPlan(plan) ? (
        <Button
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            try {
              const paymentId = await startCheckout(
                country !== null && method !== null ? { plan, country, method } : { plan },
              )
              router.push(`/dashboard/plan/checkout/${paymentId}`)
            } catch (error) {
              toast.error(errorMessage(error))
              setBusy(false)
            }
          }}
        >
          {t("tryAgain")}
        </Button>
      ) : null}
      <Link href="/dashboard/plan" className={backLink}>
        {t("backToBilling")}
      </Link>
    </div>
  )
}

function Result({ icon, title, body, action }: { icon: ReactNode; title: string; body: string | null; action: ReactNode }) {
  return (
    <Card className="items-center py-8 text-center">
      <div className="[&_svg]:size-10" aria-hidden>
        {icon}
      </div>
      <h2 role="status" className="font-heading text-xl font-bold tracking-tight">
        {title}
      </h2>
      {body ? <p className="max-w-sm text-muted-foreground">{body}</p> : null}
      {action}
    </Card>
  )
}
