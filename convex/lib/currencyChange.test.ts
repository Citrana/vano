import { describe, expect, test } from "vitest";
import { convertDiscount, convertMinor, parseRate, rateProblem } from "./currencyChange";
import { MAX_PRICE_MINOR } from "./money";

describe("convertMinor", () => {
  test("USD to KES rounds to whole shillings", () => {
    expect(convertMinor(2500, 129.3, "KES")).toBe(323_300); // 25 × 129.3 = 3,232.50 → 3,233 KSh
  });
  test("KES to USD rounds to cents", () => {
    expect(convertMinor(325_000, 0.00775, "USD")).toBe(2519);
  });
  test("never below one step, zero stays zero", () => {
    expect(convertMinor(100, 0.0001, "USD")).toBe(1);
    expect(convertMinor(0, 130, "KES")).toBe(0);
  });
  test("null above the highest price", () => {
    expect(convertMinor(MAX_PRICE_MINOR, 2, "KES")).toBeNull();
  });
});

describe("convertDiscount", () => {
  test("percent is untouched, money is converted", () => {
    expect(convertDiscount({ kind: "percent", value: 20 }, 130, "KES")).toEqual({ kind: "percent", value: 20 });
    expect(convertDiscount({ kind: "amount", value: 500 }, 130, "KES")).toEqual({ kind: "amount", value: 65_000 });
  });
});

describe("rates", () => {
  test("parse and bounds", () => {
    expect(parseRate("129,5")).toBe(129.5);
    expect(parseRate("abc")).toBeNull();
    expect(parseRate("0")).toBeNull();
    expect(parseRate("1000000")).toBeNull();
    expect(rateProblem(1.23456)).toBe("invalid");
    expect(rateProblem(1.2345)).toBeNull();
  });
});
