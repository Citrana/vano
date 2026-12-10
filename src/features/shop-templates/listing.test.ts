import { describe, expect, test } from "vitest"
import { listingAccess, listingQuery, pageNumbers, paginate, parsePaging } from "./listing"

describe("Shop page paging", () => {
  test("reads page, show and view from the link, defaults for anything else", () => {
    expect(parsePaging({ page: "3", show: "24", view: "list" })).toEqual({ page: 3, perPage: 24, view: "list" })
    expect(parsePaging({ page: "-1", show: "999", view: "x" })).toEqual({ page: 1, perPage: 12, view: "grid" })
  })
  test("writes only what differs from the default, next to the filters", () => {
    expect(listingQuery("", { page: 1, perPage: 12, view: "grid" })).toBe("")
    expect(listingQuery("?cat=shoes", { page: 2, perPage: 36, view: "list" })).toBe("?cat=shoes&page=2&show=36&view=list")
  })
  test("slices the results and never goes past the last page", () => {
    const items = Array.from({ length: 46 }, (_, i) => i)
    expect(paginate(items, 1, 12)).toMatchObject({ page: 1, pages: 4, from: 1, to: 12, total: 46 })
    expect(paginate(items, 9, 12)).toMatchObject({ page: 4, from: 37, to: 46 })
    expect(paginate([], 1, 12)).toMatchObject({ pages: 1, from: 0, to: 0 })
  })
  test("page numbers keep the ends and the neighbours", () => {
    expect(pageNumbers(1, 4)).toEqual([1, 2, 3, 4])
    expect(pageNumbers(6, 20)).toEqual([1, 2, null, 5, 6, 7, null, 19, 20])
  })
})

describe("Shop page filters", () => {
  test("shown whatever the product count; the plan and 'off' still apply", () => {
    expect(listingAccess({ show: true, categories: false, sale: true, panel: false })).toEqual({ show: true, categories: true, sale: true, panel: true })
    expect(listingAccess({ show: true, categories: false, sale: false, panel: false })).toEqual({ show: true, categories: true, sale: false, panel: false })
    expect(listingAccess({ show: false, categories: false, sale: false, panel: false }).show).toBe(false)
  })
})
