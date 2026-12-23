import type { Metadata } from "next"
import { ArrowUpRightIcon } from "lucide-react"
import { getLocale, getTranslations } from "next-intl/server"
import Link from "next/link"
import { lowestPlanFor, planNameIn } from "../../../../convex/lib/planCatalog"
import { FREE_TEMPLATE, TEMPLATE_IDS } from "../../../../convex/lib/templates/registry"
import { buttonVariants } from "@/components/ui/button"
import { getPlanCatalog } from "@/features/marketing/pricing/data"
import { TemplateCardPreview } from "@/features/marketing/templates/card-preview"
import { previewShopPage, previewSlug } from "@/features/marketing/templates/preview-model"
import { CtaBand } from "@/features/marketing/shared/cta-band"
import { PageIntro } from "@/features/marketing/shared/page-intro"
import { ShopLocaleProvider } from "@/features/public/shop-locale-provider"
import { NO_FILTERS } from "@/features/public/filters/shop-filters"
import { buildShopModel } from "@/features/shop-templates/page-model"
import { BRAND_NAME } from "../../../../convex/lib/brand"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("TemplatesPage")
  const title = t("metaTitle")
  const description = t("metaDescription")
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: "/templates" },
    openGraph: { type: "website", siteName: BRAND_NAME, url: "/templates", title, description },
    twitter: { card: "summary_large_image", title, description },
  }
}

/** Every shop template, each with a full preview on sample data. No login. */
export default async function TemplatesPage() {
  const t = await getTranslations("TemplatesPage")
  const tt = await getTranslations("ShopTemplates")
  const ta = await getTranslations("Public.about")
  const cards = TEMPLATE_IDS.map((id) => ({ id, model: buildShopModel(previewShopPage(id), NO_FILTERS) }))
  // Plan names come from the plan config, never from the text.
  const catalog = await getPlanCatalog()
  const plan = planNameIn(catalog, lowestPlanFor(catalog, "allTemplates") ?? "enterprise", await getLocale())
  return (
    <>
      <PageIntro eyebrow={t("eyebrow")} title={t("title")} subtitle={t("subtitle")} />
      <section className="px-4 pt-4 pb-16 md:pb-24">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-8">
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map(({ id, model }) => (
            <li key={id} className="flex flex-col gap-3 rounded-xl border bg-card p-4">
              {/* The template's own page, in English like its previews. */}
              <ShopLocaleProvider language="en">
                <TemplateCardPreview
                  look={model.look}
                  shop={model.shop}
                  currency={model.currency}
                  products={model.products}
                  access={model.access}
                  label={t("pictureLabel", { name: tt(`names.${id}`) })}
                />
              </ShopLocaleProvider>
              <h2 className="text-xl font-bold">{tt(`names.${id}`)}</h2>
              <p className="flex-1 text-base text-muted-foreground">{t(`descriptions.${id}`)}</p>
              <p className="text-sm font-medium">{id === FREE_TEMPLATE ? t("onEveryPlan") : t("fromPlan", { plan })}</p>
              <Link href={`/${previewSlug(id)}`} target="_blank" rel="noopener" className={buttonVariants({ variant: "outline", size: "lg" })}>
                {t("preview", { name: tt(`names.${id}`) })}
                <ArrowUpRightIcon aria-hidden />
                <span className="sr-only">{ta("opensNewTab")}</span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="text-center text-sm text-muted-foreground">{t("note")}</p>
        </div>
      </section>
      <CtaBand />
    </>
  )
}
