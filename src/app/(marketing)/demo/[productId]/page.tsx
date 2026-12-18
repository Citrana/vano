import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"
import { notFound } from "next/navigation"
import { DEMO_PRODUCTS } from "@/features/marketing/demo/demo-shop"
import { DEMO_SOURCE, PreviewProduct } from "@/features/marketing/templates/preview-page"

export function generateStaticParams() {
  return DEMO_PRODUCTS.map((p) => ({ productId: p.id }))
}

export const dynamicParams = false

export async function generateMetadata({ params }: PageProps<"/demo/[productId]">): Promise<Metadata> {
  const { productId } = await params
  const product = DEMO_SOURCE.sample.products.find((p) => p.id === productId)
  if (!product) return {}
  const t = await getTranslations("Demo")
  return {
    title: { absolute: `${product.name} – ${t("shopName")}` },
    description: product.description,
    // Sample products: keep them out of search results.
    robots: { index: false },
  }
}

export default async function DemoProductPage({ params }: PageProps<"/demo/[productId]">) {
  const { productId } = await params
  if (!DEMO_SOURCE.sample.products.some((p) => p.id === productId)) notFound()
  return <PreviewProduct source={DEMO_SOURCE} productId={productId} />
}
