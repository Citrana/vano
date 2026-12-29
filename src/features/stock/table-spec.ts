import { CATEGORY_KEYS } from "../../../convex/lib/catalog"
import { AGE_KEYS, ageMinDays, STOCK_STATUSES } from "../../../convex/lib/stockPage"
import type { TableSpec } from "../../components/data-table/url-state"
import { foldText } from "../product/category-search"

/** The pills: the row statuses, then "Not selling" (a view over products quiet for 30+ days). */
export const STOCK_VIEWS = [...STOCK_STATUSES, "notSelling"] as const

/**
 * /dashboard/stock URL keys (the shared list, CLAUDE.md "UI"): status (the
 * pills above the list), age (the chips of "Not selling") and category. The whole list is loaded, so search,
 * filters and pages run in the browser; 10 rows a page.
 */
export const STOCK_SPEC = {
  filters: [
    { kind: "select", key: "status", options: STOCK_VIEWS },
    { kind: "select", key: "age", options: AGE_KEYS },
    { kind: "select", key: "category", options: CATEGORY_KEYS },
  ],
  pageSizes: [10, 20, 50],
} as const satisfies TableSpec

export type StockFilterRow = { name: string; code: string | null; category: string; status: string; notSelling: boolean; ageDays: number }

/** Search (name or code, no case / accents), status and category. Empty = everything. */
export function matchesStock(
  row: StockFilterRow,
  { search, category, status, age = "" }: { search: string; category: string; status: string; age?: string },
): boolean {
  if (category && row.category !== category) return false
  if (status === "notSelling") {
    if (!row.notSelling || row.ageDays < ageMinDays(age)) return false
  } else if (status && row.status !== status) return false
  const needle = foldText(search)
  if (!needle) return true
  return foldText(row.name).includes(needle) || foldText(row.code ?? "").includes(needle)
}

/** The Not selling view: oldest first (longest quiet), then by name. */
export function sortNotSelling<R extends { ageDays: number; name: string }>(rows: readonly R[]): R[] {
  return [...rows].sort((a, b) => b.ageDays - a.ageDays || a.name.localeCompare(b.name))
}
