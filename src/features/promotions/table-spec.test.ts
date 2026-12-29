import { describe, expect, test } from "vitest"
import { matchesPromotion, PROMOTIONS_SPEC } from "./table-spec"

describe("promotions table spec", () => {
  test("status filter lists the sale statuses", () => {
    expect(PROMOTIONS_SPEC.filters[0].options).toEqual(["running", "scheduled", "paused", "ended"])
  })
  test("matches by status and by name without case or accents", () => {
    const row = { name: "Soldes d'Été", status: "running" as const }
    expect(matchesPromotion(row, { search: "", status: "" })).toBe(true)
    expect(matchesPromotion(row, { search: "ete", status: "" })).toBe(true)
    expect(matchesPromotion(row, { search: "noel", status: "" })).toBe(false)
    expect(matchesPromotion(row, { search: "", status: "ended" })).toBe(false)
    expect(matchesPromotion(row, { search: "SOLDES", status: "running" })).toBe(true)
  })
})
