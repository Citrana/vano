import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"
import { DEMO_SOURCE, PreviewHome } from "@/features/marketing/templates/preview-page"
import { BRAND_NAME } from "../../../../convex/lib/brand"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Demo")
  const title = t("metaTitle")
  const description = t("metaDescription")
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: "/demo" },
    openGraph: { type: "website", siteName: BRAND_NAME, url: "/demo", title, description },
    twitter: { card: "summary_large_image", title, description },
  }
}

export default async function DemoShopPage({ searchParams }: PageProps<"/demo">) {
  return <PreviewHome source={DEMO_SOURCE} params={await searchParams} />
}
