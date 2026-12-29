import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { DAY_MS } from "../lib/plans";
import {
  as,
  builtInRoles,
  insertRole,
  insertUserWithRole,
  newTest,
  sellerWithShop,
  setSubscription,
  shopArgs,
  type T,
} from "../lib/test.utils";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-18T12:00:00Z"));
});
afterEach(() => vi.useRealTimers());

const page = { numItems: 20, cursor: null };
const subOf = (t: T, shopId: Id<"shops">) =>
  t.run((ctx) => ctx.db.query("subscriptions").withIndex("by_shopId", (q) => q.eq("shopId", shopId)).unique());
const audit = (t: T) => t.run((ctx) => ctx.db.query("auditLogs").collect());

async function world(t: T) {
  const ids = await builtInRoles(t);
  const admin = await insertUserWithRole(t, "boss@vano.app", ids.super_admin);
  const viewer = await insertUserWithRole(t, "v@vano.app", await insertRole(t, "Billing viewer", ["billing.view"]));
  const amani = await sellerWithShop(t, "amani@shop.cd", { slug: "chez-amani", name: "Chez Amani" });
  const zawadi = await sellerWithShop(t, "zawadi@shop.ke", { slug: "zawadi", name: "Zawadi Shoes" });
  return { admin, viewer, amani, zawadi };
}

describe("admin.billing lists", () => {
  test("subscriptions: filter by plan, status, end date and search by shop name", async () => {
    const t = newTest();
    const w = await world(t);
    const now = Date.now();
    await setSubscription(t, w.zawadi.shopId, { plan: "business", status: "active", periodEnd: now + 40 * DAY_MS });
    const list = (args: object) =>
      as(t, w.viewer).query(api.admin.billing.subscriptions, { paginationOpts: page, ...args });

    expect((await list({})).page).toHaveLength(2);
    expect((await list({ plan: "business" })).page.map((s) => s.shopName)).toEqual(["Zawadi Shoes"]);
    expect((await list({ status: "trialing" })).page.map((s) => s.shopName)).toEqual(["Chez Amani"]);
    expect((await list({ plan: "pro", status: "active" })).page).toEqual([]);
    // Zawadi ends in 40 days, Amani's trial in about 61.
    expect((await list({ endsTo: now + 50 * DAY_MS })).page.map((s) => s.shopName)).toEqual(["Zawadi Shoes"]);
    expect((await list({ endsFrom: now + 50 * DAY_MS })).page.map((s) => s.shopName)).toEqual(["Chez Amani"]);
    expect((await list({ endsTo: now + 35 * DAY_MS, status: "active" })).page).toEqual([]);
    expect((await list({ search: "zawadi" })).page.map((s) => s.shopName)).toEqual(["Zawadi Shoes"]);
    expect((await list({ search: "amani", plan: "business" })).page).toEqual([]);
  });

  test("payments: filter by plan, status, date and search", async () => {
    const t = newTest();
    const w = await world(t);
    await t.run(async (ctx) => {
      const base = { userId: w.amani.userId, currency: "KES" as const, provider: "mock" as const };
      await ctx.db.insert("payments", { ...base, shopId: w.amani.shopId, shopName: "Chez Amani", plan: "pro", amountMinor: 29900, status: "succeeded" });
      await ctx.db.insert("payments", { ...base, shopId: w.zawadi.shopId, shopName: "Zawadi Shoes", plan: "business", amountMinor: 100000, status: "failed" });
    });
    const list = (args: object) => as(t, w.viewer).query(api.admin.billing.payments, { paginationOpts: page, ...args });
    expect((await list({})).page.map((p) => p.shopName)).toEqual(["Zawadi Shoes", "Chez Amani"]);
    expect((await list({ status: "failed" })).page.map((p) => p.plan)).toEqual(["business"]);
    expect((await list({ plan: "pro", status: "succeeded" })).page).toHaveLength(1);
    expect((await list({ plan: "pro" })).page).toHaveLength(1);
    expect((await list({ from: Date.now() + 1 })).page).toEqual([]);
    expect((await list({ search: "amani" })).page.map((p) => p.plan)).toEqual(["pro"]);
  });

  test("both lists sort their date column both ways", async () => {
    const t = newTest();
    const w = await world(t);
    const now = Date.now();
    await setSubscription(t, w.zawadi.shopId, { plan: "business", status: "active", periodEnd: now + 40 * DAY_MS });
    await t.run(async (ctx) => {
      const base = { userId: w.amani.userId, currency: "KES" as const, provider: "mock" as const, plan: "pro" as const, amountMinor: 29900 };
      await ctx.db.insert("payments", { ...base, shopId: w.amani.shopId, shopName: "Chez Amani", status: "succeeded" });
      await ctx.db.insert("payments", { ...base, shopId: w.zawadi.shopId, shopName: "Zawadi Shoes", status: "failed" });
    });
    const subs = (args: object) =>
      as(t, w.viewer).query(api.admin.billing.subscriptions, { paginationOpts: page, ...args }).then((r) => r.page.map((s) => s.shopName));
    const pays = (args: object) =>
      as(t, w.viewer).query(api.admin.billing.payments, { paginationOpts: page, ...args }).then((r) => r.page.map((p) => p.shopName));

    // Zawadi ends in 40 days, Amani's trial in about 61.
    expect(await subs({})).toEqual(["Zawadi Shoes", "Chez Amani"]);
    expect(await subs({ order: "desc" })).toEqual(["Chez Amani", "Zawadi Shoes"]);
    expect(await subs({ order: "desc", plan: "business", status: "active" })).toEqual(["Zawadi Shoes"]);
    expect(await pays({})).toEqual(["Zawadi Shoes", "Chez Amani"]);
    expect(await pays({ order: "asc" })).toEqual(["Chez Amani", "Zawadi Shoes"]);
    expect(await pays({ order: "asc", status: "failed" })).toEqual(["Zawadi Shoes"]);
  });

  test("payment: one payment for the drawer; null for an unknown id", async () => {
    const t = newTest();
    const w = await world(t);
    const id = await t.run((ctx) =>
      ctx.db.insert("payments", {
        userId: w.amani.userId,
        shopId: w.amani.shopId,
        shopName: "Chez Amani",
        plan: "pro",
        amountMinor: 29900,
        currency: "KES",
        provider: "mock",
        status: "failed",
      }),
    );
    expect(await as(t, w.viewer).query(api.admin.billing.payment, { paymentId: id })).toMatchObject({
      _id: id,
      shopName: "Chez Amani",
      status: "failed",
      amountMinor: 29900,
    });
    expect(await as(t, w.viewer).query(api.admin.billing.payment, { paymentId: "nope" })).toBeNull();
    await expect(as(t, w.amani.userId).query(api.admin.billing.payment, { paymentId: id })).rejects.toThrow(/FORBIDDEN/);
  });

  test("forShop shows the plan and recent payments; null for a bad id", async () => {
    const t = newTest();
    const w = await world(t);
    const panel = await as(t, w.viewer).query(api.admin.billing.forShop, { shopId: w.amani.shopId });
    expect(panel).toMatchObject({ plan: "pro", status: "trialing", source: "trial", payments: [] });
    expect(await as(t, w.viewer).query(api.admin.billing.forShop, { shopId: "nope" })).toBeNull();
  });

  test("needs billing.view; sellers are refused", async () => {
    const t = newTest();
    const w = await world(t);
    await expect(as(t, w.amani.userId).query(api.admin.billing.subscriptions, { paginationOpts: page })).rejects.toThrow(/FORBIDDEN/);
    await expect(as(t, w.amani.userId).query(api.admin.billing.payments, { paginationOpts: page })).rejects.toThrow(/FORBIDDEN/);
    await expect(t.query(api.admin.billing.forShop, { shopId: w.amani.shopId })).rejects.toThrow(/NOT_AUTHENTICATED/);
  });
});

describe("admin.billing.grant / extend", () => {
  test("grant puts the shop on the plan for N days and logs who, why and what changed", async () => {
    const t = newTest();
    const w = await world(t);
    await as(t, w.admin).mutation(api.admin.billing.grant, {
      shopId: w.amani.shopId,
      plan: "enterprise",
      days: 90,
      reason: "  Partner programme  ",
    });
    const sub = await subOf(t, w.amani.shopId);
    expect(sub).toMatchObject({ plan: "enterprise", status: "active", source: "admin", periodEnd: Date.now() + 90 * DAY_MS });
    const [log] = await audit(t);
    expect(log).toMatchObject({
      action: "subscription.grant",
      actorId: w.admin,
      targetType: "subscription",
      targetId: w.amani.shopId,
      targetLabel: "Chez Amani",
      details: { plan: "enterprise", days: 90, reason: "Partner programme", previousPlan: "pro", periodEnd: "2027-02-16", previousEnd: "2027-01-18" },
    });
  });

  test("extend adds days to the current end; Free has nothing to extend", async () => {
    const t = newTest();
    const w = await world(t);
    const before = (await subOf(t, w.amani.shopId))!.periodEnd!;
    await as(t, w.admin).mutation(api.admin.billing.extend, { shopId: w.amani.shopId, days: 10, reason: "Support delay" });
    expect((await subOf(t, w.amani.shopId))!.periodEnd).toBe(before + 10 * DAY_MS);
    expect((await audit(t)).map((l) => l.action)).toEqual(["subscription.extend"]);

    await setSubscription(t, w.zawadi.shopId, { plan: "free", status: "free" });
    await expect(
      as(t, w.admin).mutation(api.admin.billing.extend, { shopId: w.zawadi.shopId, days: 10, reason: "Support delay" }),
    ).rejects.toThrow(/PLAN_INVALID/);
  });

  test("reason and days are required and bounded", async () => {
    const t = newTest();
    const w = await world(t);
    const grant = (days: number, reason: string) =>
      as(t, w.admin).mutation(api.admin.billing.grant, { shopId: w.amani.shopId, plan: "pro", days, reason });
    await expect(grant(30, "   ")).rejects.toThrow(/REASON_INVALID/);
    await expect(grant(0, "Partner programme")).rejects.toThrow(/DAYS_INVALID/);
    await expect(grant(400, "Partner programme")).rejects.toThrow(/DAYS_INVALID/);
    expect(await audit(t)).toEqual([]);
  });

  test("needs billing.manage, never on your own shop", async () => {
    const t = newTest();
    const w = await world(t);
    const args = { shopId: w.amani.shopId, plan: "pro" as const, days: 30, reason: "Partner programme" };
    await expect(as(t, w.viewer).mutation(api.admin.billing.grant, args)).rejects.toThrow(/FORBIDDEN/);
    await expect(as(t, w.amani.userId).mutation(api.admin.billing.grant, args)).rejects.toThrow(/FORBIDDEN/);

    const ownShop = await as(t, w.admin).mutation(api.shops.create, shopArgs({ slug: "boss-shop" }));
    await expect(as(t, w.admin).mutation(api.admin.billing.grant, { ...args, shopId: ownShop })).rejects.toThrow(/CANNOT_MODIFY_SELF/);
    await expect(
      as(t, w.admin).mutation(api.admin.billing.extend, { shopId: ownShop, days: 5, reason: "Partner programme" }),
    ).rejects.toThrow(/CANNOT_MODIFY_SELF/);
  });

  test("deleting a shop removes its subscription but keeps its payments", async () => {
    const t = newTest();
    const w = await world(t);
    await t.run((ctx) =>
      ctx.db.insert("payments", {
        shopId: w.amani.shopId, shopName: "Chez Amani", userId: w.amani.userId, plan: "pro",
        amountMinor: 29900, currency: "KES", provider: "mock", status: "succeeded",
      }),
    );
    await as(t, w.admin).mutation(api.admin.shops.remove, { shopId: w.amani.shopId });
    expect(await subOf(t, w.amani.shopId)).toBeNull();
    expect((await as(t, w.viewer).query(api.admin.billing.payments, { paginationOpts: page })).page).toHaveLength(1);
  });
});

describe("admin.billing stats", () => {
  const base = (w: Awaited<ReturnType<typeof world>>) => ({
    userId: w.amani.userId,
    shopId: w.amani.shopId,
    shopName: "Chez Amani",
    plan: "pro" as const,
    currency: "KES" as const,
  });

  test("super admin only: a billing.view role is refused", async () => {
    const t = newTest();
    const w = await world(t);
    const args = { now: Date.now(), includeTest: false };
    await expect(as(t, w.viewer).query(api.admin.billing.stats, args)).rejects.toThrow(/FORBIDDEN/);
    await expect(as(t, w.amani.userId).query(api.admin.billing.stats, args)).rejects.toThrow(/FORBIDDEN/);
    expect(await as(t, w.admin).query(api.admin.billing.stats, args)).toEqual({ currencies: [], truncated: false });
  });

  test("counts live payments by default; test payments, range and method follow the args", async () => {
    const t = newTest();
    const w = await world(t);
    await t.run(async (ctx) => {
      await ctx.db.insert("payments", { ...base(w), amountMinor: 1000, provider: "paystack", status: "succeeded", method: "mpesa" });
      await ctx.db.insert("payments", { ...base(w), amountMinor: 2000, provider: "paystack", status: "succeeded", method: "card" });
      await ctx.db.insert("payments", { ...base(w), amountMinor: 4000, provider: "mock", status: "succeeded" });
      await ctx.db.insert("payments", { ...base(w), amountMinor: 500, provider: "paystack", status: "failed", testMode: true });
    });
    const run = (extra: object = {}) =>
      as(t, w.admin).query(api.admin.billing.stats, { now: Date.now(), includeTest: false, ...extra });
    expect((await run()).currencies[0]!.received).toEqual({ amountMinor: 3000, count: 2, shops: 1 });
    expect((await run({ includeTest: true })).currencies[0]!.received.amountMinor).toBe(7000);
    expect((await run({ method: "mpesa" })).currencies[0]!.received.amountMinor).toBe(1000);
    expect((await run({ from: Date.now() + DAY_MS })).currencies).toEqual([]);
  });

  test("expected renewals: paid shops ending within 7 days", async () => {
    const t = newTest();
    const w = await world(t);
    const now = Date.now();
    await setSubscription(t, w.zawadi.shopId, { plan: "business", status: "active", periodEnd: now + 3 * DAY_MS });
    await setSubscription(t, w.amani.shopId, { plan: "pro", status: "active", periodEnd: now + 20 * DAY_MS });
    const [k] = (await as(t, w.admin).query(api.admin.billing.stats, { now, includeTest: false })).currencies;
    expect(k!.renewals.shops).toBe(1);
    expect(k!.renewals.amountMinor).toBeGreaterThan(0);
  });

  test("payments list: method and hideTest filters", async () => {
    const t = newTest();
    const w = await world(t);
    await t.run(async (ctx) => {
      await ctx.db.insert("payments", { ...base(w), amountMinor: 1, provider: "paystack", status: "succeeded", method: "mpesa" });
      await ctx.db.insert("payments", { ...base(w), amountMinor: 2, provider: "mock", status: "succeeded", method: "card" });
    });
    const list = async (args: object) =>
      (await as(t, w.viewer).query(api.admin.billing.payments, { paginationOpts: page, ...args })).page.map((p) => p.amountMinor);
    expect(await list({})).toHaveLength(2);
    expect(await list({ method: "card" })).toEqual([2]);
    expect(await list({ hideTest: true })).toEqual([1]);
    expect(await list({ hideTest: true, method: "card" })).toEqual([]);
  });
});
