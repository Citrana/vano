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

import { ageDays, ageMinDays, bandCounts, inShopDays, isNotSelling, tiedUp } from "./stockPage";

describe("not selling rules", () => {
  const DAY = 86_400_000;
  test("age: days since the last sale, else since the product was added", () => {
    expect(ageDays({ lastSoldAt: 10 * DAY }, 0, 40 * DAY)).toBe(30);
    expect(ageDays({}, 0, 40 * DAY)).toBe(40);
    expect(ageDays({}, 0, 40 * DAY + DAY - 1)).toBe(40);
    expect(ageDays({}, 5 * DAY, 0)).toBe(0);
    expect(inShopDays(0, 240 * DAY)).toBe(240);
  });

  test("30 days is the first stuck day; never a sold-out product", () => {
    expect(isNotSelling("available", 29)).toBe(false);
    expect(isNotSelling("available", 30)).toBe(true);
    expect(isNotSelling("runningLow", 30)).toBe(true);
    expect(isNotSelling("noCount", 30)).toBe(true);
    expect(isNotSelling("soldOut", 500)).toBe(false);
  });

  test("chips are cumulative minimums", () => {
    expect(bandCounts([29, 30, 60, 89, 90, 179, 180, 365])).toEqual({ "30d": 7, "60d": 6, "3m": 4, "6m": 2, "1y": 1 });
    expect(ageMinDays("3m")).toBe(90);
    expect(ageMinDays("")).toBe(0);
  });

  test("tied up: pieces x selling price; products without a count are listed, not valued", () => {
    expect(tiedUp([{ pieces: 2, price: 5000 }, { price: 9000 }])).toEqual({ count: 2, value: 10_000 });
  });
});
