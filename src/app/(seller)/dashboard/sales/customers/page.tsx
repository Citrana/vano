"use client"

import { Suspense } from "react"
import { ErrorState, LoadingState } from "@/components/states/states"
import { QueryBoundary } from "@/components/states/query-boundary"
import { CustomersPage } from "@/features/customers/customers-page"

export default function CustomersRoute() {
  return (
    <QueryBoundary fallback={(retry) => <ErrorState onRetry={retry} />}>
      <Suspense fallback={<LoadingState />}>
        <CustomersPage />
      </Suspense>
    </QueryBoundary>
  )
}
