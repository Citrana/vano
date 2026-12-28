import { describe, expect, test } from "vitest";
import { addProblem, adjustProblem, cleanShortText, leftOf, leftPercent, lowAtProblem, lowLevel, stockStatus, stockTotals } from "./stockPage";

describe("stock page rules", () => {
  test("status: no count, sold out, running low at the product's level (default 3), available", () => {
    expect(stockStatus({})).toBe("noCount");
    expect(stockStatus({ pieces: 0 })).toBe("soldOut");
    expect(stockStatus({ pieces: 3 })).toBe("runningLow");
    expect(stockStatus({ pieces: 4 })).toBe("available");
    expect(stockStatus({ pieces: 10, lowStockAt: 10 })).toBe("runningLow");
    expect(stockStatus({ pieces: 1, lowStockAt: 0 })).toBe("available");
    expect(lowLevel({})).toBe(3);
  });

  test("left of = left + sold; the bar is clamped", () => {
    expect(leftOf(11, 13)).toBe(24);
    expect(leftOf(5, undefined)).toBe(5);
    expect(leftPercent(11, 24)).toBe(46);
    expect(leftPercent(0, 0)).toBe(0);
    expect(leftPercent(30, 24)).toBe(100);
  });

  test("inputs", () => {
    expect(addProblem(1, 0)).toBeNull();
    expect(addProblem(0, 0)).toBe("range");
    expect(addProblem(1.5, 0)).toBe("range");
    expect(addProblem(2, 99_999)).toBe("range");
    expect(adjustProblem(0)).toBeNull();
    expect(adjustProblem(-1)).toBe("range");
    expect(lowAtProblem(0)).toBeNull();
    expect(lowAtProblem(999)).toBeNull();
    expect(lowAtProblem(1000)).toBe("range");
    expect(cleanShortText("  a   b ")).toBe("a b");
    expect(cleanShortText("   ")).toBeNull();
  });

  test("totals skip products with no count", () => {
    expect(stockTotals([{ pieces: 2, price: 100 }, { price: 999 }, { pieces: 0, price: 50 }])).toEqual({ units: 2, value: 200 });
  });
});
