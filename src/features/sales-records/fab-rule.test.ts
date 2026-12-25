import { describe, expect, it } from "vitest"
import { fabVisible } from "./fab-rule"

const yes = { ready: true, allowed: true }

describe("fabVisible", () => {
  it("shows on dashboard pages for people who can record", () => {
    expect(fabVisible("/dashboard", yes)).toBe(true)
    expect(fabVisible("/dashboard/sales", yes)).toBe(true)
  })
  it("hides on the Record a sale page and below it", () => {
    expect(fabVisible("/dashboard/sales/record", yes)).toBe(false)
    expect(fabVisible("/dashboard/sales/record/x", yes)).toBe(false)
  })
  it("hides without permission or while unknown", () => {
    expect(fabVisible("/dashboard", { ready: true, allowed: false })).toBe(false)
    expect(fabVisible("/dashboard", { ready: false, allowed: false })).toBe(false)
  })
})
