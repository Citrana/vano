import { describe, expect, test } from "vitest"
import { customAt, parsePeriod, periodAt, periodQuery, stepPeriod } from "./period"

const TODAY = "2026-12-25" // a Friday

describe("analytics period picker", () => {
  test("defaults to this month, to date", () => {
    expect(parsePeriod({}, TODAY)).toEqual({ kind: "month", anchor: TODAY, from: "2026-12-01", to: TODAY, toDate: true })
    expect(parsePeriod({ period: "nonsense", date: "2026-13-40" }, TODAY).from).toBe("2026-12-01")
  })

  test("week starts on Monday; a finished week is whole", () => {
    expect(periodAt("week", TODAY, TODAY)).toMatchObject({ from: "2026-12-21", to: TODAY, toDate: true })
    expect(periodAt("week", "2026-12-16", TODAY)).toMatchObject({ from: "2026-12-14", to: "2026-12-20", toDate: false })
    expect(periodAt("day", "2026-12-03", TODAY)).toMatchObject({ from: "2026-12-03", to: "2026-12-03" })
  })

  test("a day in the future is pulled back to today", () => {
    expect(periodAt("day", "2027-01-05", TODAY).from).toBe(TODAY)
  })

  test("custom: ordered, not in the future, at most a year", () => {
    expect(parsePeriod({ period: "custom", from: "2026-11-10", to: "2026-11-20" }, TODAY)).toMatchObject({ kind: "custom", from: "2026-11-10", to: "2026-11-20" })
    expect(customAt("2026-12-30", "2027-02-01", TODAY)).toMatchObject({ from: "2026-12-25", to: "2026-12-25" })
    expect(customAt("2020-01-01", "2026-11-30", TODAY).from).toBe("2025-11-30")
    expect(parsePeriod({ period: "custom" }, TODAY)).toMatchObject({ from: "2026-11-26", to: TODAY })
  })

  test("stepping goes back by period and never into the future", () => {
    const month = periodAt("month", TODAY, TODAY)
    expect(stepPeriod(month, -1, TODAY)).toMatchObject({ from: "2026-11-01", to: "2026-11-30", toDate: false })
    expect(stepPeriod(month, 1, TODAY)).toBeNull()
    const jan = periodAt("month", "2026-01-15", TODAY)
    expect(stepPeriod(jan, -1, TODAY)).toMatchObject({ from: "2025-12-01" })
    expect(stepPeriod(periodAt("month", "2026-11-10", TODAY), 1, TODAY)).toMatchObject({ from: "2026-12-01", toDate: true })
    expect(stepPeriod(periodAt("week", TODAY, TODAY), -1, TODAY)).toMatchObject({ from: "2026-12-14", to: "2026-12-20" })
    expect(stepPeriod(periodAt("day", TODAY, TODAY), -1, TODAY)).toMatchObject({ from: "2026-12-24" })
    expect(stepPeriod(customAt("2026-11-10", "2026-11-20", TODAY), -1, TODAY)).toBeNull()
  })

  test("the address leaves out what is default", () => {
    expect(periodQuery(periodAt("month", TODAY, TODAY), TODAY)).toEqual({})
    expect(periodQuery(periodAt("week", TODAY, TODAY), TODAY)).toEqual({ period: "week" })
    expect(periodQuery(periodAt("month", "2026-11-10", TODAY), TODAY)).toEqual({ period: "month", date: "2026-11-10" })
    expect(periodQuery(customAt("2026-11-10", "2026-11-20", TODAY), TODAY)).toEqual({ period: "custom", from: "2026-11-10", to: "2026-11-20" })
    const state = periodAt("week", "2026-12-02", TODAY)
    expect(parsePeriod(periodQuery(state, TODAY), TODAY)).toEqual(state)
  })
})
