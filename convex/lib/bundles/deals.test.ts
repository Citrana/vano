import { describe, expect, it } from "vitest";
import { dealSaving, isUsableDeal } from "./deals";

describe("deals", () => {
  it("saves up to the N dearest items minus the price", () => {
    expect(dealSaving([400, 500, 600, 700], 3, 1500)).toBe(300);
    expect(dealSaving([400, 500, 600, 700], 3, 1800)).toBe(0);
  });
  it("needs N products and a saving", () => {
    expect(isUsableDeal([400, 500], 3, 100)).toBe(false);
    expect(isUsableDeal([400, 500, 600], 3, 1500)).toBe(false);
    expect(isUsableDeal([400, 500, 600], 3, 1400)).toBe(true);
  });
});
