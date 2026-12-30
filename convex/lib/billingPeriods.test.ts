import { describe, expect, test } from "vitest";
import {
  DEFAULT_PERIODS,
  bestValueMonths,
  enabledPeriod,
  maxDiscountPercent,
  periodDays,
  periodTerms,
  periodsOf,
  periodsProblem,
  type PeriodSetting,
} from "./billingPeriods";

const table = (over: Partial<Record<1 | 3 | 6 | 12, Partial<PeriodSetting>>> = {}): PeriodSetting[] =>
  DEFAULT_PERIODS.map((p) => ({ ...p, ...over[p.months] }));

describe("periodDays", () => {
  test("30 days a month, 12 months = 365", () => {
    expect([1, 3, 6, 12].map((m) => periodDays(m as 1 | 3 | 6 | 12))).toEqual([30, 90, 180, 365]);
  });
});

describe("periodsProblem", () => {
  test("defaults are valid; 1 month stays on at 0 %", () => {
    expect(periodsProblem(DEFAULT_PERIODS)).toBeNull();
    expect(periodsProblem(table({ 1: { enabled: false } }))).toBe("discount:1");
    expect(periodsProblem(table({ 1: { discountPercent: 5 } }))).toBe("discount:1");
  });
  test("discount is a whole number from 0 to 90", () => {
    expect(periodsProblem(table({ 12: { discountPercent: 90 } }))).toBeNull();
    expect(periodsProblem(table({ 12: { discountPercent: 91 } }))).toBe("discount:12");
    expect(periodsProblem(table({ 3: { discountPercent: -1 } }))).toBe("discount:3");
    expect(periodsProblem(table({ 6: { discountPercent: 2.5 } }))).toBe("discount:6");
    expect(periodsProblem(table({ 6: { discountPercent: Number.NaN } }))).toBe("discount:6");
  });
  test("every period exactly once", () => {
    expect(periodsProblem(DEFAULT_PERIODS.slice(1))).toBe("periods");
    expect(periodsProblem([...DEFAULT_PERIODS.slice(0, 3), DEFAULT_PERIODS[2]])).toBe("periods");
  });
  test("a missing or broken stored table falls back to the defaults", () => {
    expect(periodsOf(undefined)).toEqual(DEFAULT_PERIODS);
    expect(periodsOf(table({ 3: { discountPercent: 200 } }))).toEqual(DEFAULT_PERIODS);
  });
});

describe("periodTerms", () => {
  test("1 month is the plain price", () => {
    expect(periodTerms(29900, { months: 1, discountPercent: 0 })).toMatchObject({
      days: 30,
      listMinor: 29900,
      totalMinor: 29900,
      savedMinor: 0,
    });
  });
  test("a discount is rounded to whole currency units", () => {
    const t = periodTerms(29900, { months: 12, discountPercent: 20 });
    expect(t.listMinor).toBe(358800);
    expect(t.totalMinor).toBe(287000); // 2870.40 → 2870
    expect(t.totalMinor % 100).toBe(0);
    expect(t.savedMinor).toBe(71800);
    expect(t.days).toBe(365);
    expect(t.monthlyEquivalentMinor).toBe(23900); // 239.17 → 239
  });
  test("never above the list price or below one unit", () => {
    expect(periodTerms(100, { months: 3, discountPercent: 90 }).totalMinor).toBe(100);
    expect(periodTerms(100000, { months: 3, discountPercent: 0 }).totalMinor).toBe(300000);
  });
});

describe("helpers", () => {
  test("only enabled periods can be bought", () => {
    const t = table({ 3: { enabled: true, discountPercent: 5 } });
    expect(enabledPeriod(t, 3)?.discountPercent).toBe(5);
    expect(enabledPeriod(t, 6)).toBeNull();
    expect(enabledPeriod(t, 2)).toBeNull();
  });
  test("best value is the longest discounted period that is on", () => {
    expect(bestValueMonths(DEFAULT_PERIODS)).toBeNull();
    expect(bestValueMonths(table({ 3: { enabled: true, discountPercent: 5 }, 6: { enabled: true, discountPercent: 10 } }))).toBe(6);
    expect(bestValueMonths(table({ 12: { enabled: false, discountPercent: 30 }, 3: { enabled: true, discountPercent: 5 } }))).toBe(3);
  });
  test("max discount for the pricing note", () => {
    expect(maxDiscountPercent(DEFAULT_PERIODS)).toBeNull();
    expect(maxDiscountPercent(table({ 12: { enabled: true, discountPercent: 25 }, 3: { enabled: true, discountPercent: 5 } }))).toBe(25);
  });
});
