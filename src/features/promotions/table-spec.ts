import { SALE_STATUSES, type SaleStatus } from "../../../convex/lib/sales/active"
import type { TableSpec } from "../../components/data-table/url-state"
import { foldText } from "../product/category-search"

/**
 * Offers and Bundles lists (the shared `DataTable`): the same status filter
 * (`?status=`) and a name search, run in the browser over the whole list.
 */
export const PROMOTIONS_SPEC = {
  filters: [{ kind: "select", key: "status", options: SALE_STATUSES }],
  pageSizes: [10, 20, 50],
} as const satisfies TableSpec

/** What the table needs of an offer or a bundle. */
export type PromotionListRow = {
  id: string
  name: string
  status: SaleStatus
  /** "15% off" or "Any 3 for KES 1,000". */
  terms: string
  products: number
  dates: string
  /** Paused by the seller or an admin. */
  paused: boolean
}

/** Name search (no case / accents) and status. Empty = everything. */
export function matchesPromotion(row: Pick<PromotionListRow, "name" | "status">, { search, status }: { search: string; status: string }): boolean {
  if (status && row.status !== status) return false
  const needle = foldText(search)
  return !needle || foldText(row.name).includes(needle)
}
