import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"
import { ComingSoon } from "@/features/marketing/features/coming-soon"
import { FeatureRows } from "@/features/marketing/features/feature-rows"
import { HowItWorks } from "@/features/marketing/features/how-it-works"
import { NextLinks } from "@/features/marketing/features/next-links"
import { PageIntro } from "@/features/marketing/shared/page-intro"
import { BRAND_NAME } from "../../../../convex/lib/brand"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Features")
  const title = t("metaTitle")
  const description = t("metaDescription")
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: "/features" },
    openGraph: { type: "website", siteName: BRAND_NAME, url: "/features", title, description },
    twitter: { card: "summary_large_image", title, description },
  }
}

export default async function FeaturesPage() {
  const t = await getTranslations("Features")
  return (
    <>
      <PageIntro spacious eyebrow={t("eyebrow")} title={t("title")} subtitle={t("subtitle")} />
      <FeatureRows />
      <HowItWorks />
      <ComingSoon />
      <NextLinks />
    </>
  )
}
