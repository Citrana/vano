import { describe, expect, it } from "vitest"
import { problemLabels } from "./problem-labels"

describe("problemLabels", () => {
  const labels = { name: "Name", discountValue: "Percent off", productIds: "Products" }
  const order = ["name", "discountValue", "productIds"]
  it("lists failing fields in page order", () => {
    expect(problemLabels({ productIds: {}, name: {} }, labels, order)).toEqual(["Name", "Products"])
  })
  it("is empty without errors or for unknown keys", () => {
    expect(problemLabels({}, labels, order)).toEqual([])
    expect(problemLabels({ other: {} }, labels, order)).toEqual([])
  })
})
