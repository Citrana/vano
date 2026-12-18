import { PreviewProduct, previewTemplate, templateSource } from "@/features/marketing/templates/preview-page"

export default async function TemplatePreviewProductPage({ params }: PageProps<"/templates/[template]/[productId]">) {
  const { template, productId } = await params
  return <PreviewProduct source={templateSource(previewTemplate(template))} productId={productId} />
}
