"use client"

import { Suspense } from "react"
import { ErrorState, LoadingState } from "@/components/states/states"
import { QueryBoundary } from "@/components/states/query-boundary"
import { StockPage } from "@/features/stock/stock-page"

export default function StockRoute() {
  return (
    <QueryBoundary fallback={(retry) => <ErrorState onRetry={retry} />}>
      {/* The list keeps its filters in the address (useSearchParams). */}
      <Suspense fallback={<LoadingState />}>
        <StockPage />
      </Suspense>
    </QueryBoundary>
  )
}
