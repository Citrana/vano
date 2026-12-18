import { notFound, redirect } from "next/navigation"
import { TEMPLATES, type TemplateId, type TemplatePage } from "../../../../convex/lib/templates/registry"
import { parseShopFilters } from "@/features/public/filters/shop-filters"
import { ShopLocaleProvider } from "@/features/public/shop-locale-provider"
import { listingAccess, parsePaging } from "@/features/shop-templates/listing"
import { buildProductModel, buildShopModel } from "@/features/shop-templates/page-model"
import { TEMPLATE_PAGES } from "@/features/shop-templates/pages"
import { sampleProductPage, sampleShopPage, previewSlug } from "./preview-model"
import { DEMO_SAMPLE, SAMPLE_SHOPS, type SampleShop } from "./samples"

/**
 * The pages of a template preview (`/templates/<id>/…`): the template's own
 * public pages on a sample shop, in `demo` mode (nothing is read, counted
 * or ordered from a real shop). Always English, like the template texts.
 */

/** What a preview draws: the template, the sample shop and the link base its links stay inside. */
export type PreviewSource = { template: TemplateId; sample: SampleShop; slug: string }

export const templateSource = (template: TemplateId): PreviewSource => ({ template, sample: SAMPLE_SHOPS[template], slug: previewSlug(template) })

/** The /demo shop: the Aura template on the demo products, same pages and builders as the gallery. */
export const DEMO_SOURCE: PreviewSource = { template: "aura", sample: DEMO_SAMPLE, slug: "demo" }

type Params = Record<string, string | string[] | undefined>

export function previewTemplate(value: string): TemplateId {
  if (!Object.hasOwn(TEMPLATES, value)) notFound()
  return value as TemplateId
}

export async function PreviewHome({ source, params }: { source: PreviewSource; params: Params }) {
  const { template } = source
  const model = buildShopModel(sampleShopPage(source.sample, source.slug), parseShopFilters(params))
  const { Shop } = TEMPLATE_PAGES[template]
  return (
    <ShopLocaleProvider language="en">
      <Shop {...model} mode="demo" />
    </ShopLocaleProvider>
  )
}

/** The template's Shop, About or Contact page; a template without it goes to its home. */
export async function PreviewMenuPage({ source, page, params = {} }: { source: PreviewSource; page: TemplatePage; params?: Params }) {
  const { template } = source
  const { Listing, About, Contact } = TEMPLATE_PAGES[template]
  if (!TEMPLATES[template].pages.includes(page)) redirect(`/${source.slug}`)
  const data = sampleShopPage(source.sample, source.slug)
  const model = buildShopModel(data, parseShopFilters(params), listingAccess(data.filters))
  const info = { shop: model.shop, look: model.look, currency: model.currency, products: model.products, filtersSearch: model.access.panel }
  return (
    <ShopLocaleProvider language="en">
      {page === "shop" && Listing ? <Listing {...model} mode="demo" paging={parsePaging(params)} /> : null}
      {page === "about" && About ? <About {...info} mode="demo" /> : null}
      {page === "contact" && Contact ? <Contact {...info} mode="demo" /> : null}
    </ShopLocaleProvider>
  )
}

export async function PreviewProduct({ source, productId }: { source: PreviewSource; productId: string }) {
  const { template } = source
  const page = sampleProductPage(source.sample, source.slug, productId)
  if (!page) notFound()
  const { Product, usesCatalog } = TEMPLATE_PAGES[template]
  const model = buildProductModel(page, usesCatalog ? sampleShopPage(source.sample, source.slug) : null)
  return (
    <ShopLocaleProvider language="en">
      <Product {...model} mode="demo" />
    </ShopLocaleProvider>
  )
}
