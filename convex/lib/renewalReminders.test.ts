import { describe, expect, test } from "vitest";
import { DAY_MS } from "./plans";
import { dueReminder } from "./renewalReminders";
import type { SubscriptionState } from "./subscriptions";

const NOW = Date.UTC(2026, 10, 18, 12);
const yearPlan = (endInDays: number): SubscriptionState => ({
  plan: "pro",
  status: "active",
  periodStart: NOW - 365 * DAY_MS + endInDays * DAY_MS,
  periodEnd: NOW + endInDays * DAY_MS,
});

describe("dueReminder with a long period", () => {
  test("a 12-month plan is reminded only in its last 7, 3 and 1 days", () => {
    expect(dueReminder(yearPlan(200), NOW)).toBeNull();
    expect(dueReminder(yearPlan(30), NOW)).toBeNull();
    expect(dueReminder(yearPlan(7), NOW)).toBe(7);
    expect(dueReminder(yearPlan(3), NOW)).toBe(3);
    expect(dueReminder(yearPlan(1), NOW)).toBe(1);
  });
});
