import { PreviewHome, previewTemplate } from "@/features/marketing/templates/preview-page"

export default async function TemplatePreviewPage({ params, searchParams }: PageProps<"/templates/[template]">) {
  const template = previewTemplate((await params).template)
  return <PreviewHome template={template} params={await searchParams} />
}
