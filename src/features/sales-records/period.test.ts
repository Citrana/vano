import { describe, expect, it } from "vitest"
import { activePeriod, insightsRange, periodRange } from "./period"

const NOW = Date.UTC(2026, 9, 23, 12)

describe("sales period", () => {
  it("builds the quick ranges in the shop's zone", () => {
    expect(periodRange("last7", NOW, "UTC")).toEqual({ from: "2026-10-17", to: "2026-10-23" })
    expect(periodRange("thisMonth", NOW, "UTC")).toEqual({ from: "2026-10-01", to: "2026-10-23" })
    expect(periodRange("all", NOW, "UTC")).toEqual({ from: "", to: "" })
  })
  it("finds the active chip, or none for a custom range", () => {
    expect(activePeriod({}, NOW, "UTC")).toBe("all")
    expect(activePeriod({ from: "2026-10-17", to: "2026-10-23" }, NOW, "UTC")).toBe("last7")
    expect(activePeriod({ from: "2026-10-02", to: "2026-10-03" }, NOW, "UTC")).toBeNull()
  })
  it("gives the insights an always valid range", () => {
    expect(insightsRange({}, "2026-10-23")).toEqual({ from: "2000-01-01", to: "2026-10-23" })
    expect(insightsRange({ from: "2026-11-01", to: "2026-10-01" }, "2026-10-23")).toEqual({ from: "2026-10-01", to: "2026-10-01" })
  })
})
