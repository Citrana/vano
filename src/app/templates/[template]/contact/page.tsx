import { PreviewMenuPage, previewTemplate, templateSource } from "@/features/marketing/templates/preview-page"

export default async function TemplatePreviewContactPage({ params, searchParams }: PageProps<"/templates/[template]/contact">) {
  const template = previewTemplate((await params).template)
  return <PreviewMenuPage source={templateSource(template)} page="contact" params={await searchParams} />
}
