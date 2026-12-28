import { CATEGORY_KEYS } from "../../../convex/lib/catalog"
import { STOCK_STATUSES } from "../../../convex/lib/stockPage"
import type { TableSpec } from "../../components/data-table/url-state"
import { foldText } from "../product/category-search"

/**
 * /dashboard/stock URL keys (the shared list, CLAUDE.md "UI"): status (the
 * pills above the list) and category. The whole list is loaded, so search,
 * filters and pages run in the browser; 10 rows a page.
 */
export const STOCK_SPEC = {
  filters: [
    { kind: "select", key: "status", options: STOCK_STATUSES },
    { kind: "select", key: "category", options: CATEGORY_KEYS },
  ],
  pageSizes: [10, 20, 50],
} as const satisfies TableSpec

export type StockFilterRow = { name: string; code: string | null; category: string; status: string }

/** Search (name or code, no case / accents), status and category. Empty = everything. */
export function matchesStock(
  row: StockFilterRow,
  { search, category, status }: { search: string; category: string; status: string },
): boolean {
  if (category && row.category !== category) return false
  if (status && row.status !== status) return false
  const needle = foldText(search)
  if (!needle) return true
  return foldText(row.name).includes(needle) || foldText(row.code ?? "").includes(needle)
}
