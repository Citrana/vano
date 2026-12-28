"use client"

import { Suspense } from "react"
import { ErrorState, LoadingState } from "@/components/states/states"
import { QueryBoundary } from "@/components/states/query-boundary"
import { RecordSalePage } from "@/features/sales-records/record-sale-page"

export default function RecordSaleRoute() {
  return (
    <QueryBoundary fallback={(retry) => <ErrorState onRetry={retry} />}>
      {/* The link's product, size and colour live in the address (useSearchParams). */}
      <Suspense fallback={<LoadingState />}>
        <RecordSalePage />
      </Suspense>
    </QueryBoundary>
  )
}
