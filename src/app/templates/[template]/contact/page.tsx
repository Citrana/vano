import { PreviewMenuPage, previewTemplate } from "@/features/marketing/templates/preview-page"

export default async function TemplatePreviewContactPage({ params, searchParams }: PageProps<"/templates/[template]/contact">) {
  const template = previewTemplate((await params).template)
  return <PreviewMenuPage template={template} page="contact" params={await searchParams} />
}
