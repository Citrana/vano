import { CampaignEditor } from "@/features/admin/emails/campaign-editor"
import { RequirePermission } from "@/features/admin/shell/admin-gate"

export default async function EditCampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return (
    <RequirePermission permission="emails.send">
      <CampaignEditor campaignId={id} />
    </RequirePermission>
  )
}
