import { PreviewMenuPage, previewTemplate, templateSource } from "@/features/marketing/templates/preview-page"

export default async function TemplatePreviewShopPage({ params, searchParams }: PageProps<"/templates/[template]/shop">) {
  const template = previewTemplate((await params).template)
  return <PreviewMenuPage source={templateSource(template)} page="shop" params={await searchParams} />
}
