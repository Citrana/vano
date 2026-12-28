import { describe, expect, test } from "vitest";
import { customerNoteProblem, daysSince, isInactive, segmentIndex, topSpenders, usuallyBuys, type SegmentCustomer } from "./customerInsights";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 28, 12);
const c = (key: string, over: Partial<SegmentCustomer> = {}): SegmentCustomer => ({ key, orders: 1, spent: 100, firstAt: NOW - 100 * DAY, lastAt: NOW - 10 * DAY, ...over });

describe("segments", () => {
  test("New: first purchase under 30 days; Inactive: 60 days or more", () => {
    const { members } = segmentIndex([c("a", { firstAt: NOW - 29 * DAY }), c("b", { firstAt: NOW - 30 * DAY }), c("d", { lastAt: NOW - 59 * DAY }), c("e", { lastAt: NOW - 60 * DAY })], NOW);
    expect([...members.new]).toEqual(["a"]);
    expect([...members.inactive]).toEqual(["e"]);
  });
  test("Repeat is 2+ purchases, Spent once exactly 1", () => {
    const { counts } = segmentIndex([c("a"), c("b", { orders: 2 }), c("d", { orders: 5 })], NOW);
    expect(counts).toMatchObject({ all: 3, once: 1, repeat: 2 });
  });
  test("Top spenders: top 10%, at least one, ties kept, nobody at zero", () => {
    const many = Array.from({ length: 20 }, (_, i) => c(`k${i}`, { spent: 100 + i }));
    expect([...topSpenders(many)].sort()).toEqual(["k18", "k19"]);
    expect([...topSpenders([c("a", { spent: 5 }), c("b", { spent: 3 })])]).toEqual(["a"]);
    expect([...topSpenders([c("a", { spent: 5 }), c("b", { spent: 5 })])].sort()).toEqual(["a", "b"]);
    expect(topSpenders([c("a", { spent: 0 })]).size).toBe(0);
  });
  test("days", () => {
    expect(daysSince(NOW - 2.5 * DAY, NOW)).toBe(2);
    expect(daysSince(NOW + DAY, NOW)).toBe(0);
    expect(isInactive(NOW - 60 * DAY, NOW)).toBe(true);
  });
});

describe("usuallyBuys", () => {
  const item = (category: string, total: number, size?: string, color?: string) => ({ category, size, color, quantity: 1, total });
  test("needs two purchases", () => {
    expect(usuallyBuys([item("shoes", 100)], 1)).toBeNull();
  });
  test("counts most frequent first and groups sizes by category", () => {
    const r = usuallyBuys([item("shoes", 100, "42", "black"), item("shoes", 200, "42", "black"), item("tops", 90, "M", "white")], 3)!;
    expect(r.colors).toEqual([{ value: "black", count: 2 }, { value: "white", count: 1 }]);
    expect(r.categories[0]).toEqual({ value: "shoes", count: 2 });
    expect(r.sizes).toEqual([{ category: "shoes", sizes: [{ value: "42", count: 2 }] }, { category: "tops", sizes: [{ value: "M", count: 1 }] }]);
    expect(r.typicalSpend).toBe(130);
  });
  test("shows only details that exist", () => {
    const r = usuallyBuys([item("bags", 100), item("bags", 100)], 2)!;
    expect(r.colors).toEqual([]);
    expect(r.sizes).toEqual([]);
  });
});

test("note limit", () => {
  expect(customerNoteProblem("x".repeat(500))).toBeNull();
  expect(customerNoteProblem("x".repeat(501))).toBe("tooLong");
});
