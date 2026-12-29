"use client"

import { useTranslations } from "next-intl"
import Link from "next/link"
import { isInProgress } from "../../../convex/lib/paymentHistory"
import { buttonVariants } from "@/components/ui/button"

/**
 * "You have a payment in progress" (Plan tab only): shown while the open
 * payment is under an hour old. An older one is "Expired" in the history;
 * it is still applied if the provider confirms it later.
 */
export function OpenPaymentBanner({ paymentId, startedAt, now }: { paymentId: string | null; startedAt: number | null; now: number }) {
  const t = useTranslations("Billing")
  if (paymentId === null || startedAt === null || !isInProgress({ status: "pending", createdAt: startedAt }, now)) return null
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-secondary p-3 text-sm">
      <span>{t("openPayment")}</span>
      <Link href={`/dashboard/plan/checkout/${paymentId}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
        {t("openPaymentLink")}
      </Link>
    </div>
  )
}
