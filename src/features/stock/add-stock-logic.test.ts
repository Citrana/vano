import { describe, expect, test } from "vitest"
import { PIECES_MAX } from "../../../convex/lib/stock"
import { addPreview, cleanQuantity, quantityOf, stepQuantity } from "./add-stock-logic"

describe("add stock quantity", () => {
  test("keeps digits only and drops leading zeros", () => {
    expect(cleanQuantity("a1b2")).toBe("12")
    expect(cleanQuantity("007")).toBe("7")
    expect(cleanQuantity("-5.5")).toBe("55")
    expect(quantityOf("")).toBeNaN()
    expect(quantityOf("12")).toBe(12)
  })

  test("preview shows now and the new total", () => {
    expect(addPreview(2, 5)).toEqual({ now: 2, total: 7 })
    expect(addPreview(null, 4)).toEqual({ now: null, total: 4 })
  })

  test("preview is null for an invalid quantity", () => {
    expect(addPreview(2, 0)).toBeNull()
    expect(addPreview(2, 1.5)).toBeNull()
    expect(addPreview(2, Number.NaN)).toBeNull()
    expect(addPreview(PIECES_MAX, 1)).toBeNull()
  })

  test("− and + stay between 1 and the room left", () => {
    expect(stepQuantity("", 1, 2)).toBe("1")
    expect(stepQuantity("3", 1, 2)).toBe("4")
    expect(stepQuantity("1", -1, 2)).toBe("1")
    expect(stepQuantity(String(PIECES_MAX - 2), 1, 2)).toBe(String(PIECES_MAX - 2))
  })
})
