import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"
import { notFound, redirect } from "next/navigation"
import { catalogPath, TEMPLATES } from "../../../../convex/lib/templates/registry"
import { getShopPage } from "@/features/public/data"
import { isFiltering, parseShopFilters, shopFiltersToQuery } from "@/features/public/filters/shop-filters"
import { buildShopModel } from "@/features/shop-templates/page-model"
import { TEMPLATE_PAGES } from "@/features/shop-templates/pages"
import { ShopLocaleProvider } from "@/features/public/shop-locale-provider"
import { ShopUnavailable } from "@/features/public/shop-unavailable"
import { MixProvider } from "@/features/public/use-mixed-products"
import { ViewTracker } from "@/features/public/view-tracker"

export async function generateMetadata({ params }: PageProps<"/[slug]">): Promise<Metadata> {
  const { slug } = await params
  const page = await getShopPage(slug)
  // Suspended: the layout's metadata applies (noindex).
  if (!page || page.suspended) return {}
  const { shop, products } = page
  const t = await getTranslations({ locale: shop.language, namespace: "Public" })
  const description = shop.description ?? t("metaShopDescription", { shop: shop.name })
  const image = shop.logoUrl ?? products.find((p) => p.coverUrl)?.coverUrl ?? undefined
  return {
    title: { absolute: shop.name },
    description,
    alternates: { canonical: `/${shop.slug}` },
    openGraph: {
      type: "website",
      title: shop.name,
      description,
      url: `/${shop.slug}`,
      locale: shop.language === "fr" ? "fr_FR" : "en_US",
      images: image ? [{ url: image }] : undefined,
    },
    twitter: { card: image ? "summary_large_image" : "summary", title: shop.name, description, images: image ? [image] : undefined },
  }
}

export default async function ShopPage({ params, searchParams }: PageProps<"/[slug]">) {
  const { slug } = await params
  const linkFilters = parseShopFilters(await searchParams)
  const page = await getShopPage(slug)
  if (!page) notFound()
  // Layouts and pages render in parallel, so this page handles it too.
  if (page.suspended) return <ShopUnavailable name={page.name} language={page.language} />
  // A template with a Shop page applies filter links there (old and shared links keep working).
  if (isFiltering(linkFilters) && TEMPLATES[page.shop.look.template].pages.includes("shop")) {
    redirect(`${catalogPath(page.shop.look.template, page.shop.slug)}${shopFiltersToQuery(linkFilters)}`)
  }
  // CLAUDE.md "Shop templates": one model, drawn by the shop's template.
  const model = buildShopModel(page, linkFilters)
  const { Shop } = TEMPLATE_PAGES[model.look.template]

  return (
    <ShopLocaleProvider language={model.shop.language}>
      <MixProvider slug={model.shop.slug} enabled={page.shop.mixProducts}>
        <Shop {...model} mode="live" />
      </MixProvider>
      <ViewTracker shopId={page.shop._id} />
    </ShopLocaleProvider>
  )
}
