import { describe, expect, test } from "vitest"
import { matchesProduct, productStatus, type ProductListItem } from "./table-spec"

const base: ProductListItem = { name: "Robe Été", category: "clothes" as ProductListItem["category"], code: "CLO-001", soldOut: false }
const none = { search: "", category: "", status: "" }

describe("productStatus", () => {
  test("active by default", () => expect(productStatus(base)).toBe("active"))
  test("hidden by the seller or an admin wins", () => {
    expect(productStatus({ ...base, hiddenBySeller: true, soldOut: true })).toBe("hidden")
    expect(productStatus({ ...base, hidden: true })).toBe("hidden")
  })
  test("over the limit, then sold out", () => {
    expect(productStatus({ ...base, overLimit: true, soldOut: true })).toBe("overLimit")
    expect(productStatus({ ...base, soldOut: true })).toBe("soldOut")
  })
})

describe("matchesProduct", () => {
  test("no filter matches", () => expect(matchesProduct(base, none)).toBe(true))
  test("search by name without case or accents", () => {
    expect(matchesProduct(base, { ...none, search: "ete" })).toBe(true)
    expect(matchesProduct(base, { ...none, search: "robe x" })).toBe(false)
  })
  test("search by code", () => expect(matchesProduct(base, { ...none, search: "clo-0" })).toBe(true))
  test("category and status", () => {
    expect(matchesProduct(base, { ...none, category: "clothes" })).toBe(true)
    expect(matchesProduct(base, { ...none, category: "shoes" })).toBe(false)
    expect(matchesProduct(base, { ...none, status: "soldOut" })).toBe(false)
    expect(matchesProduct({ ...base, soldOut: true }, { ...none, status: "soldOut" })).toBe(true)
  })
})
