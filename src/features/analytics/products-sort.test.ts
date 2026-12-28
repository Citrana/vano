import { describe, expect, test } from "vitest"
import { searchProducts, sortProducts, type ProductRow } from "./products-sort"

const row = (name: string, items: number, revenue: number, margin: number | null = null): ProductRow => ({ productId: name, name, items, revenue, cost: null, margin })
const rows = [row("Sac", 3, 30_000, 12_000), row("Ceinture", 5, 10_000, null), row("Robe", 3, 45_000, 20_000)]

describe("products sold table", () => {
  test("sorts by pieces, revenue, margin (missing last) and name, ties by revenue then name", () => {
    expect(sortProducts(rows, "items").map((r) => r.name)).toEqual(["Ceinture", "Robe", "Sac"])
    expect(sortProducts(rows, "revenue").map((r) => r.name)).toEqual(["Robe", "Sac", "Ceinture"])
    expect(sortProducts(rows, "margin").map((r) => r.name)).toEqual(["Robe", "Sac", "Ceinture"])
    expect(sortProducts(rows, "name").map((r) => r.name)).toEqual(["Ceinture", "Robe", "Sac"])
  })
  test("search ignores case and blanks", () => {
    expect(searchProducts(rows, " ro ").map((r) => r.name)).toEqual(["Robe"])
    expect(searchProducts(rows, "")).toHaveLength(3)
    expect(searchProducts(rows, "zzz")).toEqual([])
  })
})
