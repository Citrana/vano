"use client"

import { useTranslations } from "next-intl"
import { useParams } from "next/navigation"
import { Suspense } from "react"
import { PageTitle } from "@/components/shell/page-title"
import { CheckoutView } from "@/features/billing/checkout-view"

export default function CheckoutPage() {
  const t = useTranslations("Checkout")
  const tc = useTranslations("Common")
  const { paymentId } = useParams<{ paymentId: string }>()
  return (
    <div className="mx-auto w-full max-w-lg">
      <PageTitle title={t("title")} backHref="/dashboard/settings/plan" backLabel={tc("back")} />
      <Suspense>
        <CheckoutView paymentId={paymentId} />
      </Suspense>
    </div>
  )
}
