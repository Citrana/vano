import { describe, expect, test } from "vitest"
import { matchesStock, STOCK_SPEC } from "./table-spec"

const row = { name: "Sandales Élégantes", code: "SHO-004", category: "shoes", status: "runningLow" }
const all = { search: "", category: "", status: "" }

describe("stock list filters", () => {
  test("search by name or code, ignoring case and accents", () => {
    expect(matchesStock(row, { ...all, search: "elegantes" })).toBe(true)
    expect(matchesStock(row, { ...all, search: "sho-004" })).toBe(true)
    expect(matchesStock(row, { ...all, search: "robe" })).toBe(false)
  })

  test("status and category narrow the list; empty shows everything", () => {
    expect(matchesStock(row, all)).toBe(true)
    expect(matchesStock(row, { ...all, status: "runningLow" })).toBe(true)
    expect(matchesStock(row, { ...all, status: "soldOut" })).toBe(false)
    expect(matchesStock(row, { ...all, category: "shoes" })).toBe(true)
    expect(matchesStock(row, { ...all, category: "bags" })).toBe(false)
  })

  test("the address knows the status and category keys", () => {
    expect(STOCK_SPEC.filters.map((f) => f.key)).toEqual(["status", "category"])
  })
})
