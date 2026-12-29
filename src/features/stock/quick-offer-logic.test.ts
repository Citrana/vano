import { describe, expect, test } from "vitest"
import { buildQuickOffer, quickKinds } from "./quick-offer-logic"

const NOW = Date.UTC(2026, 11, 29)
const base = { name: "Clearance", kind: "percent" as const, value: "20", days: 7, productIds: ["p1"], now: NOW }

describe("quick offer", () => {
  test("a percent offer on the chosen products, ending after the chosen days", () => {
    expect(buildQuickOffer(base)).toMatchObject({
      discount: { kind: "percent", value: 20 },
      target: { kind: "products", productIds: ["p1"] },
      endsAt: NOW + 7 * 86_400_000,
      steepConfirmed: false,
    })
  })

  test("a set price is typed in major units and stored in minor units", () => {
    expect(buildQuickOffer({ ...base, kind: "price", value: "45" })?.discount).toEqual({ kind: "price", value: 4500 })
  })

  test("refuses a wrong discount, no products or a bad name", () => {
    expect(buildQuickOffer({ ...base, value: "95" })).toBeNull()
    expect(buildQuickOffer({ ...base, value: "" })).toBeNull()
    expect(buildQuickOffer({ ...base, productIds: [] })).toBeNull()
    expect(buildQuickOffer({ ...base, name: " " })).toBeNull()
  })

  test("a set price only for one product", () => {
    expect(quickKinds(1)).toContain("price")
    expect(quickKinds(3)).not.toContain("price")
  })
})
