import { PreviewProduct, previewTemplate } from "@/features/marketing/templates/preview-page"

export default async function TemplatePreviewProductPage({ params }: PageProps<"/templates/[template]/[productId]">) {
  const { template, productId } = await params
  return <PreviewProduct template={previewTemplate(template)} productId={productId} />
}
