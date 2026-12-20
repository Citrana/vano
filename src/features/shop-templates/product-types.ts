import type { Category } from "../../../convex/lib/catalog"
import type { ResolvedLook } from "../../../convex/lib/looks/resolve"
import type { Currency } from "../../../convex/lib/money"
import type { ProductPage } from "@/features/public/data"
import type { GridItem } from "@/features/public/product-grid"
import type { TemplateMode, TemplateShop } from "./types"

/**
 * What every template's product page gets (CLAUDE.md "Shop templates"),
 * built once by the route (`buildProductModel`).
 */
export type TemplateProductProps = {
  shop: TemplateShop & { currency: Currency }
  look: ResolvedLook<string>
  product: ProductPage["product"]
  /** The shop's visible products on sale right now (a template may list them). */
  onSale: GridItem[]
  /** Categories with visible products, in the shop's order. */
  categories: Category[]
  /** The shop offers search (`FilterAccess.panel`). */
  filtersSearch: boolean
  /** The shop's visible products (a template's header search); empty when the template doesn't use the catalog. */
  products: GridItem[]
  mode: Exclude<TemplateMode, "preview">
}
