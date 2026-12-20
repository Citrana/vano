import { Suspense } from "react"
import { LoadingState } from "@/components/states/states"
import { RequirePermission } from "@/features/admin/shell/admin-gate"
import { TemplateRequestsSection } from "@/features/admin/template-requests/template-requests-section"

export default function AdminTemplateRequestsPage() {
  return (
    <RequirePermission permission="templateRequests.view">
      {/* The section reads its filters from the URL. */}
      <Suspense fallback={<LoadingState />}>
        <TemplateRequestsSection />
      </Suspense>
    </RequirePermission>
  )
}
