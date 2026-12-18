import { PreviewMenuPage, previewTemplate, templateSource } from "@/features/marketing/templates/preview-page"

export default async function TemplatePreviewAboutPage({ params, searchParams }: PageProps<"/templates/[template]/about">) {
  const template = previewTemplate((await params).template)
  return <PreviewMenuPage source={templateSource(template)} page="about" params={await searchParams} />
}
