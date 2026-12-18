import { PreviewHome, previewTemplate, templateSource } from "@/features/marketing/templates/preview-page"

export default async function TemplatePreviewPage({ params, searchParams }: PageProps<"/templates/[template]">) {
  const template = previewTemplate((await params).template)
  return <PreviewHome source={templateSource(template)} params={await searchParams} />
}
