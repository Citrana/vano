import { CampaignEditor } from "@/features/admin/emails/campaign-editor"
import { RequirePermission } from "@/features/admin/shell/admin-gate"

export default function NewCampaignPage() {
  return (
    <RequirePermission permission="emails.send">
      <CampaignEditor />
    </RequirePermission>
  )
}
