"use client"

import { ErrorState } from "@/components/states/states"
import { QueryBoundary } from "@/components/states/query-boundary"
import { PromoBarEditor } from "@/features/sales/promo-bar-editor"

export default function PromoBarPage() {
  return (
    <QueryBoundary fallback={(retry) => <ErrorState onRetry={retry} />}>
      <PromoBarEditor />
    </QueryBoundary>
  )
}
