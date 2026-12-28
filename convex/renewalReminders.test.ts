import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { internal } from "./_generated/api";
import { DAY_MS } from "./lib/plans";
import { dueReminder } from "./lib/renewalReminders";
import { newTest, sellerWithShop, setSubscription, type T } from "./lib/test.utils";
import type { SubscriptionState } from "./lib/subscriptions";

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("SITE_URL", "https://shopvano.test");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const state = (over: Partial<SubscriptionState>, now: number, days: number): SubscriptionState =>
  ({ plan: "pro", status: "active", periodStart: now - 20 * DAY_MS, periodEnd: now + days * DAY_MS, ...over }) as SubscriptionState;

describe("dueReminder", () => {
  const now = 1_800_000_000_000;
  test("7, 3 and 1 days left", () => {
    expect(dueReminder(state({}, now, 8), now)).toBeNull();
    expect(dueReminder(state({}, now, 7), now)).toBe(7);
    expect(dueReminder(state({}, now, 4), now)).toBe(7);
    expect(dueReminder(state({}, now, 3), now)).toBe(3);
    expect(dueReminder(state({}, now, 1), now)).toBe(1);
    expect(dueReminder(state({}, now, 0.4), now)).toBe(1);
  });
  test("never for trials, Free, ended or expired plans", () => {
    expect(dueReminder(state({ status: "trialing" }, now, 3), now)).toBeNull();
    expect(dueReminder(state({ plan: "free", status: "free" }, now, 3), now)).toBeNull();
    expect(dueReminder(state({}, now, -1), now)).toBeNull();
    expect(dueReminder(state({ status: "expired" }, now, 3), now)).toBeNull();
  });
});

const reminders = (t: T) => t.run((ctx) => ctx.db.query("renewalReminders").collect());
const notifications = (t: T) => t.run((ctx) => ctx.db.query("notifications").collect());

async function shopEnding(t: T, days: number, email = "seller@example.com", slug = "my-shop") {
  const seller = await sellerWithShop(t, email, { slug });
  await setSubscription(t, seller.shopId, { plan: "pro", status: "active", periodEnd: Date.now() + days * DAY_MS, source: "payment" });
  return seller;
}

describe("renewalReminderJobs.run", () => {
  test("sends an email and a notification once per step, and again for the next period", async () => {
    const t = newTest();
    const seller = await shopEnding(t, 7);
    expect(await t.mutation(internal.renewalReminderJobs.run, {})).toBe(1);
    expect(await t.mutation(internal.renewalReminderJobs.run, {})).toBe(0);
    expect(await reminders(t)).toHaveLength(1);
    expect((await notifications(t)).filter((n) => n.data.type === "plan.endingSoon")).toHaveLength(1);

    vi.setSystemTime(Date.now() + 4 * DAY_MS); // 3 days left
    expect(await t.mutation(internal.renewalReminderJobs.run, {})).toBe(1);
    vi.setSystemTime(Date.now() + 2 * DAY_MS); // 1 day left
    expect(await t.mutation(internal.renewalReminderJobs.run, {})).toBe(1);
    expect(await t.mutation(internal.renewalReminderJobs.run, {})).toBe(0);
    expect((await reminders(t)).map((r) => r.days).sort()).toEqual([1, 3, 7]);

    // A payment moves the end: new period, new reminders.
    await setSubscription(t, seller.shopId, { plan: "pro", status: "active", periodEnd: Date.now() + 6 * DAY_MS, source: "payment" });
    expect(await t.mutation(internal.renewalReminderJobs.run, {})).toBe(1);
  });

  test("a closer step skips a missed earlier one; nothing for far-off, trial, free or suspended shops", async () => {
    const t = newTest();
    await shopEnding(t, 2);
    expect(await t.mutation(internal.renewalReminderJobs.run, {})).toBe(1);
    expect((await reminders(t))[0]?.days).toBe(3);

    const far = await shopEnding(t, 20, "far@x.com", "far-shop");
    const trial = await sellerWithShop(t, "trial@x.com", { slug: "trial-shop" });
    await setSubscription(t, trial.shopId, { plan: "pro", status: "trialing", periodEnd: Date.now() + 2 * DAY_MS, source: "trial" });
    const suspended = await shopEnding(t, 2, "sus@x.com", "sus-shop");
    await t.run((ctx) => ctx.db.patch("shops", suspended.shopId, { status: "suspended" }));
    expect(await t.mutation(internal.renewalReminderJobs.run, {})).toBe(0);
    expect(far.shopId).toBeTruthy();
  });

  test("without SITE_URL no email is sent or recorded", async () => {
    const t = newTest();
    await shopEnding(t, 3);
    vi.stubEnv("SITE_URL", "");
    expect(await t.mutation(internal.renewalReminderJobs.run, {})).toBe(0);
    expect(await reminders(t)).toHaveLength(0);
  });
});
