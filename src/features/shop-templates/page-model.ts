import { promoSaleSummary } from "../../../convex/lib/looks/announcement"
import { filterOptions, limitShopFilters, type ShopFilters } from "@/features/public/filters/shop-filters"
import type { ProductPage, ShopPage } from "@/features/public/data"
import { withNewBadges } from "@/features/public/new-badges"
import type { Category } from "../../../convex/lib/catalog"
import type { FilterAccess } from "../../../convex/lib/looks/filters"
import type { TemplateProductProps } from "./product-types"
import type { TemplateShopProps } from "./types"

/**
 * The one place the shop page's data is prepared for a template
 * (CLAUDE.md "Shop templates"): the "New" badges (server clock), the
 * link's filters limited to what the shop offers, the running sale's
 * summary, whether the event banner links to the sale and whether the
 * Promo bar carries the countdown. Every template gets the same model, so
 * a feature is added here once.
 */
export function buildShopModel(page: ShopPage, linkFilters: ShopFilters, access: FilterAccess = page.filters): Omit<TemplateShopProps, "mode"> {
  const { shop } = page
  const products = withNewBadges(page.products)
  // CLAUDE.md "Shop looks": only the filters the server says this shop
  // offers (setting, product count, plan) are kept from the link.
  const filters = limitShopFilters(linkFilters, access, filterOptions(products))
  // CLAUDE.md "Sales": the "Sale" filter, the Promo bar's sale and the
  // event banner's link only exist while a sale is running.
  const sale = promoSaleSummary(products)
  const bannerLinksToSale = shop.look.banner.kind === "event" && shop.look.banner.link === "sale" && sale !== null
  // The Promo bar carries the sale's countdown; a Sale section's heading shows it only when the bar doesn't.
  const barCountdown = sale?.endsAt != null && (shop.look.announcement?.countdown ?? true)
  return {
    shop,
    look: shop.look,
    currency: shop.currency,
    products,
    filters,
    access,
    sale,
    bannerLinksToSale,
    barCountdown,
    spotlight: page.spotlight,
    offers: page.offers,
  }
}

/** The categories with visible products, in the shop's order. */
export function categoriesOf(shopCategories: readonly Category[], products: readonly { category: Category }[]): Category[] {
  const used = new Set(products.map((p) => p.category))
  return shopCategories.filter((c) => used.has(c))
}

/**
 * The product page's model. `catalog` (the shop page's data) is passed
 * only when the template uses it (the products on sale, the categories).
 */
export function buildProductModel(page: ProductPage, catalog: ShopPage | null): Omit<TemplateProductProps, "mode"> {
  const products = catalog ? withNewBadges(catalog.products) : []
  return {
    shop: page.shop,
    look: page.shop.look,
    product: page.product,
    onSale: products.filter((p) => p.sale),
    categories: categoriesOf(page.shop.categories, products),
    filtersSearch: catalog?.filters.panel ?? false,
    products,
  }
}
