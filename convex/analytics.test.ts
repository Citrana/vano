import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { TeamRole } from "./lib/team";
import { as, insertUser, newTest, productArgs, sellerWithShop, setSubscription, type T } from "./lib/test.utils";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 10, 19, 12);

async function shopOn(t: T, plan: "free" | "pro" | "business" = "business", email = "amani@shop.cd", slug = "chez-amani") {
  const { userId, shopId } = await sellerWithShop(t, email, { slug });
  await setSubscription(t, shopId, plan === "free" ? { plan, status: "free" } : { plan, status: "active", periodEnd: NOW + 60 * DAY });
  const me = as(t, userId);
  const bag = await me.mutation(api.products.create, await productArgs(t, { name: "Sac", price: 10_000, sizes: [], colors: [], pieces: 10, costPrice: 6000 }));
  const belt = await me.mutation(api.products.create, await productArgs(t, { name: "Ceinture", price: 2000, sizes: [], colors: [], category: "shoes", pieces: 4, costPrice: 1000 }));
  return { userId, shopId, me, bag, belt };
}
type Me = Awaited<ReturnType<typeof shopOn>>["me"];

const sell = (me: Me, productId: Id<"products">, soldAt: number, extra: Record<string, unknown> = {}) =>
  me.mutation(api.salesRecords.record, {
    productId,
    quantity: 1,
    finalUnitPrice: 10_000,
    source: "whatsapp" as const,
    soldAt,
    timeZone: "Africa/Kinshasa",
    ...extra,
  });

const view = (me: Me, from: string, to: string, extra: Record<string, unknown> = {}) =>
  me.query(api.analytics.summary, { now: NOW, from, to, ...extra });

/** A part that must hold data (not locked, not hidden). */
function data<P extends { locked: boolean } | null>(part: P): Exclude<P, null | { locked: true }> {
  if (part === null || part.locked) throw new Error(`expected data, got ${JSON.stringify(part)}`);
  return part as Exclude<P, null | { locked: true }>;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

describe("analytics: sales numbers", () => {
  test("totals, sources, categories, trends, products and profit from confirmed sales", async () => {
    const t = newTest();
    const { me, bag, belt } = await shopOn(t);
    await sell(me, bag, Date.UTC(2026, 10, 3, 10), { quantity: 2, finalUnitPrice: 9000 });
    await sell(me, belt, Date.UTC(2026, 10, 3, 11), { finalUnitPrice: 2000, source: "inPerson" });
    const reversed = await sell(me, bag, Date.UTC(2026, 10, 4, 10));
    await me.mutation(api.salesRecords.reverse, { recordId: reversed, expectedVersion: 1 });

    const r = await view(me, "2026-11-01", "2026-11-30");
    expect(r.sales?.summary).toEqual({ count: 2, items: 3, revenue: 20_000, discounts: 2000, average: 10_000 });
    expect(r.sales?.bySource.find((s) => s.key === "inPerson")).toMatchObject({ sales: 1, revenue: 2000 });
    expect(r.sales?.byCategory.map((c) => c.key)).toEqual(["clothes", "shoes"]);

    const trends = data(r.trends);
    expect(trends.byDay).toHaveLength(30);
    expect(trends.byDay[2]).toEqual({ key: "2026-11-03", revenue: 20_000, sales: 2, items: 3 });
    expect(trends.byDay[3].sales).toBe(0);
    expect(trends.byWeek.map((w) => w.key)).toEqual(["2026-10-26", "2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23", "2026-11-30"]);
    expect(trends.byMonth).toEqual([{ key: "2026-11", revenue: 20_000, sales: 2, items: 3 }]);

    const products = data(r.products);
    expect(products.topByRevenue.map((p) => p.name)).toEqual(["Sac", "Ceinture"]);
    expect(products.topByRevenue[0].photoUrl).not.toBeNull();
    expect(products.rows[0]).toMatchObject({ name: "Sac", items: 2, revenue: 18_000, cost: 12_000, margin: 6000 });
    // (9000-6000)*2 + (2000-1000)
    expect(data(r.profit)).toMatchObject({ profit: 7000, profitUnknown: 0 });
  });

  test("a sale made at 00:30 in the shop's zone belongs to that local day", async () => {
    const t = newTest();
    const { me, bag } = await shopOn(t);
    await sell(me, bag, Date.UTC(2026, 9, 31, 23, 30));
    expect((await view(me, "2026-11-01", "2026-11-30")).sales?.summary.count).toBe(1);
    expect((await view(me, "2026-10-01", "2026-10-31")).sales?.summary.count).toBe(0);
  });

  test("a whole month is compared with the month before, anything else with the days before it", async () => {
    const t = newTest();
    const { me, bag } = await shopOn(t);
    await sell(me, bag, Date.UTC(2026, 9, 10, 12), { finalUnitPrice: 10_000 });
    await sell(me, bag, Date.UTC(2026, 10, 10, 12), { finalUnitPrice: 12_000 });
    const month = await view(me, "2026-11-01", "2026-11-30", { period: "month" });
    expect(month.previous).toEqual({ from: "2026-10-01", to: "2026-10-31" });
    expect(month.sales?.previous).toMatchObject({ revenue: 10_000, count: 1 });
    expect(month.sales?.changes?.revenue).toEqual({ percent: 20, direction: "up" });
    expect(month.sales?.changes?.count).toEqual({ percent: 0, direction: "same" });

    const custom = await view(me, "2026-11-08", "2026-11-14");
    expect(custom.previous).toEqual({ from: "2026-11-01", to: "2026-11-07" });
    expect(custom.sales?.previous).toMatchObject({ count: 0 });
  });

  test("returns are netted, reversed sales never counted, other currencies kept apart", async () => {
    const t = newTest();
    const { me, bag, shopId } = await shopOn(t);
    const id = await sell(me, bag, Date.UTC(2026, 10, 5, 12), { quantity: 2 });
    await me.mutation(api.salesRecords.refund, { recordId: id, expectedVersion: 1, quantity: 1, amount: 10_000, restock: false });
    await sell(me, bag, Date.UTC(2026, 10, 6, 12));
    await t.run(async (ctx) => {
      const row = (await ctx.db.query("salesRecords").first())!;
      const { _id, _creationTime, ...rest } = row;
      void _id;
      void _creationTime;
      await ctx.db.insert("salesRecords", { ...rest, currency: "KES", total: 99_000, finalUnitPrice: 99_000, quantity: 1, refundedQuantity: undefined, refundedAmount: undefined, shopId });
    });
    const usd = await view(me, "2026-11-01", "2026-11-30");
    expect(usd.currencies).toEqual(["USD", "KES"]);
    expect(usd.sales?.summary).toMatchObject({ count: 2, items: 2, revenue: 20_000 });
    expect(data(usd.returns)).toMatchObject({ sales: 1, items: 1, amount: 10_000 });
    expect((await view(me, "2026-11-01", "2026-11-30", { currency: "KES" })).sales?.summary.revenue).toBe(99_000);
  });

  test("a period that is invalid or longer than a year is refused", async () => {
    const t = newTest();
    const { me } = await shopOn(t);
    for (const [from, to] of [["2026-13-01", "2026-13-02"], ["2026-11-10", "2026-11-01"], ["2025-01-01", "2026-11-30"]]) {
      await expect(view(me, from, to)).rejects.toThrow(/ANALYTICS_PERIOD_INVALID/);
    }
  });

  test("each seller only sees their own shop; signed out is refused", async () => {
    const t = newTest();
    const amani = await shopOn(t);
    const bea = await shopOn(t, "business", "bea@shop.cd", "bea-bags");
    await sell(amani.me, amani.bag, Date.UTC(2026, 10, 5, 12));
    expect((await view(bea.me, "2026-11-01", "2026-11-30")).sales?.summary.count).toBe(0);
    await expect(t.query(api.analytics.summary, { now: NOW, from: "2026-11-01", to: "2026-11-30" })).rejects.toThrow(/NOT_AUTHENTICATED/);
  });

  test("edited or deleted products don't change past numbers", async () => {
    const t = newTest();
    const { me, bag } = await shopOn(t);
    await sell(me, bag, Date.UTC(2026, 10, 5, 12));
    await me.mutation(api.products.remove, { productId: bag });
    const r = await view(me, "2026-11-01", "2026-11-30");
    expect(r.sales?.summary.revenue).toBe(10_000);
    expect(data(r.products).topByRevenue[0]).toMatchObject({ name: "Sac", revenue: 10_000 });
  });
});

describe("analytics: plans", () => {
  test("Free sees the last two months: older sales are hidden, the comparison is null", async () => {
    const t = newTest();
    const { me, bag } = await shopOn(t, "free");
    await sell(me, bag, Date.UTC(2026, 8, 15, 12)); // September: before the window
    await sell(me, bag, Date.UTC(2026, 9, 15, 12)); // October
    await sell(me, bag, Date.UTC(2026, 10, 15, 12)); // November
    const wide = await view(me, "2026-09-01", "2026-11-30");
    expect(wide).toMatchObject({ hiddenOlder: true, cutoff: "2026-10-01", range: { from: "2026-10-01", to: "2026-11-30" } });
    expect(wide.sales?.summary.count).toBe(2);
    expect(wide.previous).toBeNull();
    expect(wide.sales?.changes).toBeNull();
    // November compares with October (inside the window); October with September (not).
    expect((await view(me, "2026-11-01", "2026-11-30")).sales?.changes).not.toBeNull();
    expect((await view(me, "2026-10-01", "2026-10-31")).previous).toBeNull();
    const old = await view(me, "2026-09-01", "2026-09-30");
    expect(old).toMatchObject({ hiddenOlder: true, range: null });
    expect(old.sales?.summary.count).toBe(0);
  });

  test("Free: key numbers and stock; Pro parts are locked, Business parts are locked", async () => {
    const t = newTest();
    const { me, bag } = await shopOn(t, "free");
    await sell(me, bag, Date.UTC(2026, 10, 5, 12));
    const r = await view(me, "2026-11-01", "2026-11-30");
    expect(r.sales?.summary.count).toBe(1);
    expect(r.trends).toEqual({ locked: true });
    expect(r.products).toEqual({ locked: true });
    expect(r.profit).toEqual({ locked: true });
    expect(r.traffic).toEqual({ locked: true });
    expect(r.returns).toEqual({ locked: true });
    expect(r.team).toEqual({ locked: true });
    expect(r.offers).toEqual({ locked: true });
    expect(r.customers).toEqual({ locked: true });
    // Stock count is free; its value is cost (Pro).
    expect(r.stock).toMatchObject({ unsoldCount: 1, value: null });
  });

  test("Pro adds trends, best sellers, profit and views / taps; Business the rest", async () => {
    const t = newTest();
    const { me, shopId, bag } = await shopOn(t, "pro");
    await sell(me, bag, Date.UTC(2026, 10, 5, 12));
    await t.run((ctx) => ctx.db.insert("shopDailyStats", { shopId, day: "2026-11-05", shopViews: 5, productViews: 3, whatsappClicks: 2 }));
    await t.run((ctx) => ctx.db.insert("shopDailyStats", { shopId, day: "2026-10-05", shopViews: 1, productViews: 1, whatsappClicks: 1 }));
    const pro = await view(me, "2026-11-01", "2026-11-30");
    expect(data(pro.trends).byMonth).toHaveLength(1);
    expect(data(pro.profit).profit).toBe(4000);
    expect(data(pro.traffic)).toMatchObject({
      current: { shopViews: 5, productViews: 3, whatsappClicks: 2 },
      previous: { shopViews: 1, productViews: 1, whatsappClicks: 1 },
    });
    expect(pro.stock?.value).toMatchObject({ amount: 6000 * 9 + 1000 * 4 });
    for (const part of [pro.returns, pro.team, pro.offers, pro.customers]) expect(part).toEqual({ locked: true });

    await setSubscription(t, shopId, { plan: "business", status: "active", periodEnd: NOW + DAY });
    const biz = await view(me, "2026-11-01", "2026-11-30");
    expect(data(biz.returns)).toMatchObject({ sales: 0 });
    expect(data(biz.team).rows).toHaveLength(1);
    expect(data(biz.offers).full).toMatchObject({ sales: 1, revenue: 10_000 });
    expect(data(biz.customers)).toMatchObject({ new: 0, returning: 0, anonymous: 1 });
  });

  test("views and taps use the same day strings as UTC days, whatever the shop's zone", async () => {
    const t = newTest();
    const { me, shopId } = await shopOn(t, "pro");
    await t.run(async (ctx) => {
      for (const [day, clicks] of [["2026-11-02", 4], ["2026-11-20", 3], ["2026-10-31", 50]] as const) {
        await ctx.db.insert("shopDailyStats", { shopId, day, shopViews: 0, productViews: 0, whatsappClicks: clicks });
      }
    });
    expect(data((await view(me, "2026-11-01", "2026-11-30")).traffic).current.whatsappClicks).toBe(7);
  });

  test("offers, codes and team members (Business)", async () => {
    const t = newTest();
    const { me, bag, belt } = await shopOn(t);
    const a = await sell(me, bag, Date.UTC(2026, 10, 5, 12), { finalUnitPrice: 9000 });
    await sell(me, belt, Date.UTC(2026, 10, 6, 12), { finalUnitPrice: 1800 });
    await sell(me, bag, Date.UTC(2026, 10, 7, 12));
    await t.run(async (ctx) => {
      await ctx.db.patch("salesRecords", a, { offer: { kind: "code", code: "WELCOME10", percent: 10 } });
      const b = (await ctx.db.query("salesRecords").collect()).find((r) => r.finalUnitPrice === 1800)!;
      await ctx.db.patch("salesRecords", b._id, { offer: { kind: "sale", percent: 10 } });
    });
    const r = await view(me, "2026-11-01", "2026-11-30");
    const offers = data(r.offers);
    expect(offers.code).toMatchObject({ sales: 1, revenue: 9000 });
    expect(offers.sale).toMatchObject({ sales: 1, revenue: 1800 });
    expect(offers.full).toMatchObject({ sales: 1, revenue: 10_000 });
    expect(offers.codes).toEqual([{ code: "WELCOME10", sales: 1, revenue: 9000 }]);
    expect(data(r.team).rows[0]).toMatchObject({ sales: 3, revenue: 20_800 });
  });

  test("new and returning customers", async () => {
    const t = newTest();
    const { me, bag } = await shopOn(t);
    const neema = { customerName: "Neema", customerPhone: "+243812345678" };
    await sell(me, bag, Date.UTC(2026, 9, 5, 12), neema); // October: before the period
    await sell(me, bag, Date.UTC(2026, 10, 5, 12), neema);
    await sell(me, bag, Date.UTC(2026, 10, 6, 12), neema);
    await sell(me, bag, Date.UTC(2026, 10, 7, 12), { customerName: "Joel", customerPhone: "+243899999999" });
    await sell(me, bag, Date.UTC(2026, 10, 8, 12));
    expect(data((await view(me, "2026-11-01", "2026-11-30")).customers)).toMatchObject({ new: 1, returning: 1, anonymous: 1 });
  });
});

type RoleCase = { seesSales: boolean; profit: boolean; traffic: boolean; stock: boolean; customers: boolean };
const ROLES: Record<TeamRole | "owner", RoleCase> = {
  owner: { seesSales: true, profit: true, traffic: true, stock: true, customers: true },
  manager: { seesSales: true, profit: true, traffic: true, stock: true, customers: true },
  seller: { seesSales: true, profit: false, traffic: false, stock: true, customers: true },
  editor: { seesSales: false, profit: false, traffic: false, stock: false, customers: false },
  viewer: { seesSales: true, profit: false, traffic: true, stock: false, customers: false },
};

describe("analytics: every section follows its own permission", () => {
  test.each(Object.keys(ROLES) as (keyof typeof ROLES)[])("%s", async (role) => {
    const t = newTest();
    const { me: owner, bag, shopId } = await shopOn(t);
    await sell(owner, bag, Date.UTC(2026, 10, 5, 12), { customerName: "Neema", customerPhone: "+243812345678" });
    await t.run((ctx) => ctx.db.insert("shopDailyStats", { shopId, day: "2026-11-05", shopViews: 5, productViews: 3, whatsappClicks: 2 }));
    let me = owner;
    if (role !== "owner") {
      const { token } = await owner.mutation(api.team.createInvite, { role, language: "en" });
      const userId = await insertUser(t, `${role}@team.cd`);
      await as(t, userId).mutation(api.team.acceptInvite, { token });
      me = as(t, userId);
    }
    const want = ROLES[role];
    // An Editor has no sales, stats or reports permission: the page is closed to them.
    if (role === "editor") {
      await expect(view(me, "2026-11-01", "2026-11-30")).rejects.toThrow(/FORBIDDEN/);
      return;
    }
    const r = await view(me, "2026-11-01", "2026-11-30");
    expect(r.sales !== null).toBe(want.seesSales);
    expect(r.trends !== null).toBe(want.seesSales);
    expect(r.products !== null).toBe(want.seesSales);
    expect(r.offers !== null).toBe(want.seesSales);
    expect(r.profit !== null).toBe(want.profit);
    expect(r.traffic !== null).toBe(want.traffic);
    expect(r.stock !== null).toBe(want.stock);
    expect(r.customers !== null).toBe(want.customers && want.seesSales);

    // Cost, margin and stock value never leave the server without the profit permission.
    const text = JSON.stringify(r);
    if (!want.profit) {
      expect(text).not.toContain('"cost":6000');
      for (const row of r.products && !r.products.locked ? r.products.rows : []) expect(row).toMatchObject({ cost: null, margin: null });
      expect(r.stock?.value ?? null).toBeNull();
    } else {
      expect(r.stock?.value).toMatchObject({ amount: 6000 * 9 + 1000 * 4 });
      expect(data(r.products).rows[0]).toMatchObject({ cost: 6000, margin: 4000 });
    }
  });

  test("a signed-in person with no shop is refused", async () => {
    const t = newTest();
    const stranger = await insertUser(t, "stranger@x.cd");
    await expect(as(t, stranger).query(api.analytics.summary, { now: NOW, from: "2026-11-01", to: "2026-11-30" })).rejects.toThrow();
  });
});
