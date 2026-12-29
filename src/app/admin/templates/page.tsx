import { RequirePermission } from "@/features/admin/shell/admin-gate"
import { TemplatesSection } from "@/features/admin/templates/templates-section"

export default function AdminTemplatesPage() {
  return (
    <RequirePermission permission="templates.manage">
      <TemplatesSection />
    </RequirePermission>
  )
}
