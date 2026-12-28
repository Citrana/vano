import { toCsv } from "../analytics/csv"

export type StockCsvRow = {
  name: string
  code: string | null
  category: string
  status: string
  left: number | null
  leftOf: number | null
  sold: number
  lastSoldAt: number | null
  /** The selling price, minor units (used only for the value column). */
  price: number
}

/**
 * The Stock page as CSV (Pro `stockExport`): one line per product in the
 * list as filtered. The stock value column is added only for callers who see
 * it (`ownProfit.view`), so the file never shows more than the page.
 */
export function stockCsv(
  rows: readonly StockCsvRow[],
  labels: {
    headers: { product: string; code: string; category: string; status: string; left: string; leftOf: string; sold: string; lastSold: string; value: string }
    category: (key: string) => string
    status: (key: string) => string
    day: (ms: number) => string
    /** Formats minor units as a plain decimal number ("12.50"). */
    amount: (minor: number) => string
  },
  withValue: boolean,
): string {
  const h = labels.headers
  const headers = [h.product, h.code, h.category, h.status, h.left, h.leftOf, h.sold, h.lastSold, ...(withValue ? [h.value] : [])]
  const lines = rows.map((r) => [
    r.name,
    r.code,
    labels.category(r.category),
    labels.status(r.status),
    r.left,
    r.leftOf,
    r.sold,
    r.lastSoldAt === null ? "" : labels.day(r.lastSoldAt),
    ...(withValue ? [r.left === null ? "" : labels.amount(r.left * r.price)] : []),
  ])
  return toCsv(headers, lines)
}
