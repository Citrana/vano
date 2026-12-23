import { describe, expect, test } from "vitest";
import { buildCustomers } from "./customers";
import { historyCutoffDay, hourlyNow, withinHistory } from "./history";
import { buildInsights, weekStart } from "./insights";
import { netOf, profitOf, sumRecords } from "./pricing";
import { refundProblem } from "./rules";

const NOW = Date.UTC(2026, 10, 19, 12);

describe("history window", () => {
  test("2 months = this month and the one before; null = no limit", () => {
    expect(historyCutoffDay(2, NOW, "UTC")).toBe("2026-10-01");
    expect(historyCutoffDay(1, NOW, "UTC")).toBe("2026-11-01");
    expect(historyCutoffDay(14, NOW, "UTC")).toBe("2025-10-01");
    expect(historyCutoffDay(null, NOW, "UTC")).toBeNull();
  });
  test("uses the shop's zone for 'this month'", () => {
    // 2026-11-30 23:30 UTC is already December in Nairobi (UTC+3).
    const edge = Date.UTC(2026, 10, 30, 23, 30);
    expect(historyCutoffDay(1, edge, "UTC")).toBe("2026-11-01");
    expect(historyCutoffDay(1, edge, "Africa/Nairobi")).toBe("2026-12-01");
  });
  test("withinHistory and hourlyNow", () => {
    expect(withinHistory("2026-10-01", "2026-10-01")).toBe(true);
    expect(withinHistory("2026-09-30", "2026-10-01")).toBe(false);
    expect(withinHistory("1999-01-01", null)).toBe(true);
    expect(hourlyNow(NOW + 12_345)).toBe(NOW);
  });
});

describe("returns and profit", () => {
  const sale = { status: "recorded" as const, quantity: 3, total: 15_000, discount: 0, unitCost: 2000 };
  test("netOf never goes negative", () => {
    expect(netOf({ quantity: 3, total: 15_000, refundedQuantity: 1, refundedAmount: 5000 })).toEqual({ quantity: 2, total: 10_000 });
    expect(netOf({ quantity: 1, total: 100, refundedQuantity: 5, refundedAmount: 900 })).toEqual({ quantity: 0, total: 0 });
  });
  test("sums and profit count what is left; no cost price = unknown, never invented", () => {
    const refunded = { ...sale, refundedQuantity: 1, refundedAmount: 5000 };
    expect(sumRecords([refunded, { ...sale, status: "reversed" }])).toMatchObject({ count: 1, items: 2, revenue: 10_000 });
    expect(profitOf([refunded])).toEqual({ profit: 10_000 - 4000, unknown: 0 });
    expect(profitOf([{ ...sale, unitCost: undefined }])).toEqual({ profit: 0, unknown: 1 });
  });
  test("refundProblem", () => {
    const left = { remaining: 2, remainingTotal: 10_000 };
    expect(refundProblem({ quantity: 2, amount: 10_000 }, left)).toBeNull();
    expect(refundProblem({ quantity: 0, amount: 0 }, left)).toBe("quantity");
    expect(refundProblem({ quantity: 3, amount: 0 }, left)).toBe("quantity");
    expect(refundProblem({ quantity: 1, amount: 10_001 }, left)).toBe("amount");
    expect(refundProblem({ quantity: 1, amount: 1.5 }, left)).toBe("amount");
  });
});

describe("insights", () => {
  test("weeks start on Monday", () => {
    expect(weekStart("2026-11-15")).toBe("2026-11-09"); // Sunday
    expect(weekStart("2026-11-16")).toBe("2026-11-16"); // Monday
  });
  test("bars by day, week, month", () => {
    const base = { status: "recorded" as const, productId: "p", productName: "Sac", category: "bags" as const, source: "whatsapp" as const, soldAt: 1, discount: 0 };
    const out = buildInsights([
      { ...base, day: "2026-10-31", quantity: 1, total: 100 },
      { ...base, day: "2026-11-01", quantity: 2, total: 300 },
      { ...base, day: "2026-11-02", quantity: 1, total: 50, status: "reversed" },
    ]);
    expect(out.byMonth).toEqual([
      { key: "2026-10", revenue: 100, sales: 1, items: 1 },
      { key: "2026-11", revenue: 300, sales: 1, items: 2 },
    ]);
    expect(out.byWeek.map((b) => b.key)).toEqual(["2026-10-26"]);
    expect(out.summary).toMatchObject({ count: 2, revenue: 400 });
  });
});

describe("customers", () => {
  const r = { status: "recorded" as const, quantity: 1, total: 100, productName: "Sac", soldAt: 1 };
  test("grouped by phone, else name; reversed and fully returned sales left out", () => {
    const out = buildCustomers([
      { ...r, customerPhone: "+1", customerName: "A", soldAt: 1 },
      { ...r, customerPhone: "+1", customerName: "A2", soldAt: 5, productName: "Robe" },
      { ...r, customerName: "Bo" },
      { ...r, customerName: "bo", soldAt: 3 },
      { ...r, customerPhone: "+9", status: "reversed" as const },
      { ...r, customerPhone: "+8", refundedQuantity: 1 },
      r,
    ]);
    expect(out.map((c) => [c.key, c.orders, c.name])).toEqual([
      ["+1", 2, "A2"],
      ["name:bo", 2, "bo"],
    ]);
    expect(out[0]).toMatchObject({ lastProduct: "Robe", spent: 200 });
  });
});
