import { Suspense } from "react"
import { PaymentHistoryPage } from "@/features/billing/payment-history-page"

export default function PlanHistoryPage() {
  return (
    <Suspense>
      <PaymentHistoryPage />
    </Suspense>
  )
}
