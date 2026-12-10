import type { Metadata } from "next"
import { PreviewBar } from "@/features/marketing/templates/preview-bar"
import { previewTemplate } from "@/features/marketing/templates/preview-page"

/** Sample data: kept out of search results. */
export const metadata: Metadata = { robots: { index: false } }

export default async function TemplatePreviewLayout({ children, params }: LayoutProps<"/templates/[template]">) {
  const template = previewTemplate((await params).template)
  return (
    <div className="flex flex-1 flex-col">
      <PreviewBar template={template} />
      {children}
    </div>
  )
}
