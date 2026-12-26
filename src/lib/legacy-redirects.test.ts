import { describe, expect, test } from "vitest"
import { LEGACY_REDIRECTS } from "./legacy-redirects"

describe("legacy seller redirects", () => {
  test("Stats and Reports go to Analytics, permanently; the month of a report link is kept", () => {
    expect(LEGACY_REDIRECTS.map((r) => r.source)).toEqual(["/dashboard/reports", "/dashboard/reports", "/dashboard/stats"])
    for (const r of LEGACY_REDIRECTS) {
      expect(r.permanent).toBe(true)
      expect(r.destination.startsWith("/dashboard/analytics")).toBe(true)
    }
    const withMonth = LEGACY_REDIRECTS[0]
    const pattern = new RegExp(`^${withMonth.has[0].value}$`)
    expect(pattern.exec("2026-10")?.groups?.month).toBe("2026-10")
    expect(pattern.test("2026-13")).toBe(false)
    expect(pattern.test("last")).toBe(false)
    expect(withMonth.destination).toContain(":month-15")
  })
})
