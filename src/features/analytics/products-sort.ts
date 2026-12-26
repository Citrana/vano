export type ProductRow = { productId: string; name: string; items: number; revenue: number; cost: number | null; margin: number | null }

export const SORTS = ["items", "revenue", "margin", "name"] as const
export type ProductSort = (typeof SORTS)[number]

/** The rows in the chosen order (pure): numbers high → low, names A → Z; a missing margin goes last. */
export function sortProducts<R extends ProductRow>(rows: readonly R[], by: ProductSort): R[] {
  const compare: Record<ProductSort, (a: R, b: R) => number> = {
    items: (a, b) => b.items - a.items || b.revenue - a.revenue,
    revenue: (a, b) => b.revenue - a.revenue || b.items - a.items,
    margin: (a, b) => (b.margin ?? -Infinity) - (a.margin ?? -Infinity) || b.revenue - a.revenue,
    name: () => 0,
  }
  return [...rows].sort((a, b) => compare[by](a, b) || a.name.localeCompare(b.name))
}

/** Case-insensitive match on the product name (pure). */
export function searchProducts<R extends ProductRow>(rows: readonly R[], query: string): R[] {
  const q = query.trim().toLocaleLowerCase()
  return q === "" ? [...rows] : rows.filter((r) => r.name.toLocaleLowerCase().includes(q))
}
