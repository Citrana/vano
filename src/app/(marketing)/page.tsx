import type { Metadata } from "next"
import { getLocale, getTranslations } from "next-intl/server"
import { DemoTeaser } from "@/features/marketing/home/demo-teaser"
import { Hero } from "@/features/marketing/home/hero"
import { HeroPhone } from "@/features/marketing/home/hero-phone"
import { LegacyAnchorRedirect } from "@/features/marketing/home/legacy-anchor-redirect"
import { PricingTeaser } from "@/features/marketing/home/pricing-teaser"
import { WhyVano } from "@/features/marketing/home/why-vano"
import { getPlanTexts } from "@/features/marketing/pricing/data"
import { CtaBand } from "@/features/marketing/shared/cta-band"
import { BRAND_NAME } from "../../../convex/lib/brand"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Home")
  const title = t("metaTitle")
  const description = t("metaDescription", await getPlanTexts(await getLocale()))
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: "/" },
    openGraph: { type: "website", siteName: BRAND_NAME, url: "/", title, description },
    twitter: { card: "summary_large_image", title, description },
  }
}

export default function HomePage() {
  return (
    <>
      <LegacyAnchorRedirect />
      <Hero />
      <WhyVano />
      <HeroPhone />
      <DemoTeaser />
      <PricingTeaser />
      <CtaBand />
    </>
  )
}
