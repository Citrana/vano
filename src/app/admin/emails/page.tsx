import { Suspense } from "react"
import { LoadingState } from "@/components/states/states"
import { CampaignsSection } from "@/features/admin/emails/campaigns-section"
import { RequirePermission } from "@/features/admin/shell/admin-gate"

export default function AdminEmailsPage() {
  return (
    <RequirePermission permission="emails.view">
      {/* The section reads its filters from the URL. */}
      <Suspense fallback={<LoadingState />}>
        <CampaignsSection />
      </Suspense>
    </RequirePermission>
  )
}
