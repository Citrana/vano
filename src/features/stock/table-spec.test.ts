import { describe, expect, test } from "vitest"
import { matchesStock, sortNotSelling, STOCK_SPEC } from "./table-spec"

const row = { name: "Sandales Élégantes", code: "SHO-004", category: "shoes", status: "runningLow", notSelling: true, ageDays: 100 }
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
    expect(STOCK_SPEC.filters.map((f) => f.key)).toEqual(["status", "age", "category"])
  })

  test("Not selling keeps quiet products; an age chip is a minimum (3 months = 90 days)", () => {
    const view = { ...all, status: "notSelling" }
    expect(matchesStock(row, view)).toBe(true)
    expect(matchesStock(row, { ...view, age: "3m" })).toBe(true)
    expect(matchesStock(row, { ...view, age: "6m" })).toBe(false)
    expect(matchesStock({ ...row, notSelling: false, ageDays: 400 }, { ...view, age: "1y" })).toBe(false)
  })

  test("oldest first, ties by name", () => {
    const rows = [{ name: "B", ageDays: 40 }, { name: "A", ageDays: 40 }, { name: "C", ageDays: 400 }]
    expect(sortNotSelling(rows).map((r) => r.name)).toEqual(["C", "A", "B"])
  })
})
