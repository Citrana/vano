import { notFound, redirect } from "next/navigation"
import { TEMPLATES, type TemplateId, type TemplatePage } from "../../../../convex/lib/templates/registry"
import { parseShopFilters } from "@/features/public/filters/shop-filters"
import { ShopLocaleProvider } from "@/features/public/shop-locale-provider"
import { listingAccess, parsePaging } from "@/features/shop-templates/listing"
import { buildProductModel, buildShopModel } from "@/features/shop-templates/page-model"
import { TEMPLATE_PAGES } from "@/features/shop-templates/pages"
import { previewProductPage, previewShopPage, previewSlug } from "./preview-model"

/**
 * The pages of a template preview (`/templates/<id>/…`): the template's own
 * public pages on a sample shop, in `demo` mode (nothing is read, counted
 * or ordered from a real shop). Always English, like the template texts.
 */

type Params = Record<string, string | string[] | undefined>

export function previewTemplate(value: string): TemplateId {
  if (!Object.hasOwn(TEMPLATES, value)) notFound()
  return value as TemplateId
}

export async function PreviewHome({ template, params }: { template: TemplateId; params: Params }) {
  const model = buildShopModel(previewShopPage(template), parseShopFilters(params))
  const { Shop } = TEMPLATE_PAGES[template]
  return (
    <ShopLocaleProvider language="en">
      <Shop {...model} mode="demo" />
    </ShopLocaleProvider>
  )
}

/** The template's Shop, About or Contact page; a template without it goes to its home. */
export async function PreviewMenuPage({ template, page, params = {} }: { template: TemplateId; page: TemplatePage; params?: Params }) {
  const { Listing, About, Contact } = TEMPLATE_PAGES[template]
  if (!TEMPLATES[template].pages.includes(page)) redirect(`/${previewSlug(template)}`)
  const data = previewShopPage(template)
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

export async function PreviewProduct({ template, productId }: { template: TemplateId; productId: string }) {
  const page = previewProductPage(template, productId)
  if (!page) notFound()
  const { Product, usesCatalog } = TEMPLATE_PAGES[template]
  const model = buildProductModel(page, usesCatalog ? previewShopPage(template) : null)
  return (
    <ShopLocaleProvider language="en">
      <Product {...model} mode="demo" />
    </ShopLocaleProvider>
  )
}
