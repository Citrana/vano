import { describe, expect, test } from "vitest";
import { isTestPayment, summarizePayments, STALE_PENDING_MS, type StatPayment } from "./paymentStats";

const NOW = 1_800_000_000_000;
const pay = (over: Partial<StatPayment>): StatPayment => ({
  createdAt: NOW - 1000,
  shopId: "s1",
  plan: "pro",
  amountMinor: 1000,
  currency: "KES",
  provider: "paystack",
  status: "succeeded",
  ...over,
});
const sum = (rows: StatPayment[], includeTest = false, renewals: { currency: "KES"; amountMinor: number }[] = []) =>
  summarizePayments(rows, { now: NOW, includeTest, renewals });

describe("isTestPayment", () => {
  test("mock is test; paystack follows its flag; old paystack rows are live", () => {
    expect(isTestPayment({ provider: "mock" })).toBe(true);
    expect(isTestPayment({ provider: "paystack" })).toBe(false);
    expect(isTestPayment({ provider: "paystack", testMode: true })).toBe(true);
    expect(isTestPayment({ provider: "mock", testMode: false })).toBe(false);
  });
});

describe("summarizePayments", () => {
  test("empty gives nothing", () => expect(sum([])).toEqual([]));

  test("totals, shops, plans, average and success rate", () => {
    const [k] = sum([
      pay({ amountMinor: 3000 }),
      pay({ amountMinor: 1000, shopId: "s2", plan: "business" }),
      pay({ amountMinor: 500, status: "failed" }),
      pay({ amountMinor: 700, status: "cancelled" }),
      pay({ status: "expired" }),
    ]);
    expect(k!.received).toEqual({ amountMinor: 4000, count: 2, shops: 2 });
    expect(k!.byPlan).toEqual({ pro: 3000, business: 1000 });
    expect(k!.averageMinor).toBe(2000);
    expect(k!.failed).toEqual({ count: 2, amountMinor: 1200 });
    expect(k!.successRate).toBe(40);
  });

  test("a shop paying twice counts once as a shop", () => {
    expect(sum([pay({}), pay({})])[0]!.received).toMatchObject({ count: 2, shops: 1 });
  });

  test("pending is counted and flagged after an hour", () => {
    const [k] = sum([
      pay({ status: "pending", amountMinor: 200 }),
      pay({ status: "created", amountMinor: 300, createdAt: NOW - STALE_PENDING_MS - 1 }),
    ]);
    expect(k!.pending).toEqual({ count: 2, amountMinor: 500, stale: 1 });
    expect(k!.successRate).toBeNull();
    expect(k!.averageMinor).toBe(0);
  });

  test("test payments are left out unless included", () => {
    const rows = [pay({}), pay({ provider: "mock", amountMinor: 9000 }), pay({ testMode: true, amountMinor: 8000 })];
    expect(sum(rows)[0]!.received.amountMinor).toBe(1000);
    expect(sum(rows, true)[0]!.received.amountMinor).toBe(18000);
  });

  test("currencies are never mixed", () => {
    const result = sum([pay({ amountMinor: 1000 }), pay({ currency: "USD", amountMinor: 5 })]);
    expect(result.map((c) => [c.currency, c.received.amountMinor])).toEqual([
      ["KES", 1000],
      ["USD", 5],
    ]);
  });

  test("renewals add up per currency, even with no payments", () => {
    const [k] = sum([], false, [
      { currency: "KES", amountMinor: 300 },
      { currency: "KES", amountMinor: 700 },
    ]);
    expect(k!.renewals).toEqual({ shops: 2, amountMinor: 1000 });
  });
});
