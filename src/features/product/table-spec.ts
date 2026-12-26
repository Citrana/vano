import { CATEGORY_KEYS, type Category } from "../../../convex/lib/catalog"
import type { TableSpec } from "../../components/data-table/url-state"
import { foldText } from "./category-search"

export const PRODUCT_STATUSES = ["active", "soldOut", "hidden", "overLimit"] as const
export type ProductStatus = (typeof PRODUCT_STATUSES)[number]

/**
 * /dashboard/products URL keys (the shared list, CLAUDE.md "UI"): category
 * (the fixed list) and status. The whole list is loaded, so search, filters
 * and pages run in the browser; 10 rows a page by default.
 */
export const PRODUCTS_SPEC = {
  filters: [
    { kind: "select", key: "category", options: CATEGORY_KEYS },
    { kind: "select", key: "status", options: PRODUCT_STATUSES },
  ],
  pageSizes: [10, 20, 50],
} as const satisfies TableSpec

export type ProductListItem = {
  name: string
  category: Category
  code?: string | null
  soldOut: boolean
  hidden?: boolean
  hiddenBySeller?: boolean
  overLimit?: boolean
}

/** The one status a row shows: hidden (by an admin or the seller) first, then over the plan's limit, then sold out. */
export function productStatus(p: Pick<ProductListItem, "soldOut" | "hidden" | "hiddenBySeller" | "overLimit">): ProductStatus {
  if (p.hidden || p.hiddenBySeller) return "hidden"
  if (p.overLimit) return "overLimit"
  if (p.soldOut) return "soldOut"
  return "active"
}

/** Search (name or code, no case / accents), category and status. Empty = everything. */
export function matchesProduct(
  p: ProductListItem,
  { search, category, status }: { search: string; category: string; status: string },
): boolean {
  if (category && p.category !== category) return false
  if (status && productStatus(p) !== status) return false
  const needle = foldText(search)
  if (!needle) return true
  return foldText(p.name).includes(needle) || foldText(p.code ?? "").includes(needle)
}
