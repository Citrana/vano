"use client"

import { Suspense } from "react"
import { ErrorState, LoadingState } from "@/components/states/states"
import { QueryBoundary } from "@/components/states/query-boundary"
import { AnalyticsPage } from "@/features/analytics/analytics-page"

export default function SellerAnalyticsPage() {
  return (
    <QueryBoundary fallback={(retry) => <ErrorState onRetry={retry} />}>
      {/* The period lives in the address (useSearchParams). */}
      <Suspense fallback={<LoadingState />}>
        <AnalyticsPage />
      </Suspense>
    </QueryBoundary>
  )
}
