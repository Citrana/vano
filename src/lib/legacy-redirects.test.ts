import { describe, expect, test } from "vitest"
import { LEGACY_REDIRECTS } from "./legacy-redirects"
import { SELLER_TABS } from "../features/seller-nav/seller-nav"

const plain = LEGACY_REDIRECTS.filter((r) => !("has" in r))
const toAnalytics = LEGACY_REDIRECTS.filter((r) => r.destination.startsWith("/dashboard/analytics"))

describe("legacy seller redirects", () => {
  test("Stats and Reports go to Analytics, permanently; the month of a report link is kept", () => {
    expect(toAnalytics.map((r) => r.source)).toEqual(["/dashboard/reports", "/dashboard/reports", "/dashboard/stats"])
    const withMonth = toAnalytics[0] as Extract<(typeof LEGACY_REDIRECTS)[number], { has: unknown }>
    const pattern = new RegExp(`^${withMonth.has[0].value}$`)
    expect(pattern.exec("2026-10")?.groups?.month).toBe("2026-10")
    expect(pattern.test("2026-13")).toBe(false)
    expect(pattern.test("last")).toBe(false)
    expect(withMonth.destination).toContain(":month-15")
  })

  test("every old menu page redirects permanently to its new tab", () => {
    const to = (source: string) => plain.find((r) => r.source === source)?.destination
    expect(to("/dashboard/customers")).toBe("/dashboard/sales/customers")
    expect(to("/dashboard/promotions/offers/bundles/:path*")).toBe("/dashboard/promotions/bundles/:path*")
    expect(to("/dashboard/offers/:path*")).toBe("/dashboard/promotions/offers/:path*")
    expect(to("/dashboard/discount-codes/:path*")).toBe("/dashboard/promotions/discount-codes/:path*")
    expect(to("/dashboard/billing/:path*")).toBe("/dashboard/plan/:path*")
    expect(to("/dashboard/settings/plan/:path*")).toBe("/dashboard/plan/:path*")
    expect(to("/dashboard/team")).toBe("/dashboard/settings/team")
    expect(to("/dashboard/activity")).toBe("/dashboard/settings/activity")
    for (const r of LEGACY_REDIRECTS) expect(r.permanent).toBe(true)
  })

  test("destinations are real tab pages (or their sub-pages)", () => {
    const tabs = [...Object.values(SELLER_TABS).flat().map((t) => t.href), "/dashboard/plan", "/dashboard/plan/history"]
    for (const r of plain.filter((r) => !r.destination.includes("analytics"))) {
      const base = r.destination.replace("/:path*", "")
      expect(tabs).toContain(base)
    }
  })
})
