"use client"

import { Suspense } from "react"
import { ErrorState, LoadingState } from "@/components/states/states"
import { QueryBoundary } from "@/components/states/query-boundary"
import { BundlesList } from "@/features/bundles/bundles-list"

export default function BundlesPage() {
  return (
    <QueryBoundary fallback={(retry) => <ErrorState onRetry={retry} />}>
      {/* The status filter and the open row live in the address (useSearchParams). */}
      <Suspense fallback={<LoadingState />}>
        <BundlesList />
      </Suspense>
    </QueryBoundary>
  )
}
