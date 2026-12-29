import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"
import { notFound, redirect } from "next/navigation"
import { TEMPLATES, type TemplatePage } from "../../../convex/lib/templates/registry"
import { getShopBasics, getShopPage, getSlugRedirect } from "@/features/public/data"
import { parseShopFilters } from "@/features/public/filters/shop-filters"
import { bundleLinkState } from "@/features/public/bundle/bundle-selection"
import { MixProvider } from "@/features/public/use-mixed-products"
import { ShopLocaleProvider } from "@/features/public/shop-locale-provider"
import { ShopUnavailable } from "@/features/public/shop-unavailable"
import { ViewTracker } from "@/features/public/view-tracker"
import { listingAccess, parsePaging } from "./listing"
import { buildShopModel } from "./page-model"
import { TEMPLATE_PAGES } from "./pages"

/**
 * The server side of a template's menu pages (`/[slug]/shop`, `/about`,
 * `/contact`; CLAUDE.md "Shop templates"), shared by the three routes.
 */

/**
 * Runs in the page's layout: an old shop link keeps its path on the new
 * one, and a shop whose template hasn't this page goes to its home.
 */
export async function checkMenuPage(slug: string, page: TemplatePage): Promise<void> {
  const basics = await getShopBasics(slug)
  if (!basics) {
    const moved = await getSlugRedirect(slug)
    if (moved) redirect(`/${moved.slug}/${page}`)
    notFound()
  }
  // Suspended: the [slug] layout shows "temporarily unavailable".
  if (basics.suspended) return
  if (!TEMPLATES[basics.look.template].pages.includes(page)) redirect(`/${basics.slug}`)
}

export async function menuPageMetadata(slug: string, page: TemplatePage): Promise<Metadata> {
  const basics = await getShopBasics(slug)
  if (!basics || basics.suspended) return {}
  // Only templates with menu pages get here (`checkMenuPage`); their names are `TemplateShop.<id>.nav.*`.
  const template = basics.look.template === "classic" ? "metro" : basics.look.template
  const t = await getTranslations({ locale: basics.language, namespace: `TemplateShop.${template}` })
  const title = `${t(`nav.${page}`)} – ${basics.name}`
  return {
    title: { absolute: title },
    description: basics.description ?? undefined,
    alternates: { canonical: `/${basics.slug}/${page}` },
    openGraph: { type: "website", title, url: `/${basics.slug}/${page}`, images: basics.logoUrl ? [{ url: basics.logoUrl }] : undefined },
  }
}

export async function MenuPage({ slug, page, params = {} }: { slug: string; page: TemplatePage; params?: Record<string, string | string[] | undefined> }) {
  const data = await getShopPage(slug)
  if (!data) notFound()
  if (data.suspended) return <ShopUnavailable name={data.name} language={data.language} />
  // The Shop page has a filter sidebar whatever the product count (`listingAccess`).
  const model = buildShopModel(data, parseShopFilters(params), listingAccess(data.filters))
  const views = TEMPLATE_PAGES[model.look.template]
  const { Listing, About, Contact, Bundles } = views
  // The Bundles page needs a bundle someone can take; otherwise the shop's home.
  if (page === "bundles") {
    const asked = params.bundle
    // A link to a bundle that has ended or was removed opens the shop with a note, never an error.
    if (bundleLinkState(data.bundleDeals, typeof asked === "string" ? asked : null) === "ended") redirect(`/${slug}?bundleEnded=1`)
    if (data.bundleDeals.length === 0) redirect(`/${slug}`)
  }
  const info = { shop: model.shop, look: model.look, currency: model.currency, products: model.products, filtersSearch: model.access.panel }

  return (
    <ShopLocaleProvider language={model.shop.language}>
      {page === "shop" && Listing ? (
        <MixProvider slug={model.shop.slug} enabled={data.shop.mixProducts}>
          <Listing {...model} mode="live" paging={parsePaging(params)} />
        </MixProvider>
      ) : null}
      {page === "about" && About ? <About {...info} /> : null}
      {page === "contact" && Contact ? <Contact {...info} /> : null}
      {page === "bundles" && Bundles ? <Bundles {...info} deals={data.bundleDeals} /> : null}
      <ViewTracker shopId={data.shop._id} />
    </ShopLocaleProvider>
  )
}
