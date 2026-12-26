import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { as, insertUser, newTest, productArgs, sellerWithShop, setSubscription, type T } from "./lib/test.utils";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 10, 19, 12);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  vi.stubEnv("SITE_URL", "http://localhost:3000");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

/** A Business USD shop with two products (one with a cost price), an amount sale and a code. */
async function shop(t: T, email = "amani@shop.cd", slug = "chez-amani") {
  const { userId, shopId } = await sellerWithShop(t, email, { slug });
  await setSubscription(t, shopId, { plan: "business", status: "active", periodEnd: NOW + 60 * DAY });
  const me = as(t, userId);
  const dress = await me.mutation(api.products.create, await productArgs(t, { name: "Robe", price: 2500, costPrice: 1000 }));
  const bag = await me.mutation(api.products.create, await productArgs(t, { name: "Sac", price: 10_000, category: "shoes", sizes: [], colors: [] }));
  const saleId = await me.mutation(api.sales.create, {
    name: "Promo",
    discount: { kind: "amount", value: 500 },
    target: { kind: "shop", excludedIds: [] },
    endsAt: NOW + 2 * DAY,
    display: { countdown: true, badge: true, label: true },
    steepConfirmed: false,
  });
  const percentSale = await me.mutation(api.sales.create, {
    name: "Soldes",
    discount: { kind: "percent", value: 20 },
    target: { kind: "shop", excludedIds: [] },
    endsAt: NOW + 3 * DAY,
    display: { countdown: true, badge: true, label: true },
    steepConfirmed: false,
  });
  const codeId = await me.mutation(api.discountCodes.create, {
    code: "MINUS5",
    discount: { kind: "amount", value: 500 },
    target: { kind: "shop", excludedIds: [] as Id<"products">[] },
    endsAt: NOW + 2 * DAY,
  });
  return { userId, shopId, me, dress, bag, saleId, percentSale, codeId };
}

const get = <T2 extends "products" | "sales" | "discountCodes" | "shops">(t: T, table: T2, id: Id<T2>) =>
  t.run((ctx) => ctx.db.get(table, id));

describe("shopCurrency.change", () => {
  test("converts prices, cost prices, amount offers and codes; percent offers stay; activity is logged", async () => {
    const t = newTest();
    const { me, shopId, dress, bag, saleId, percentSale, codeId } = await shop(t);
    const result = await me.mutation(api.shopCurrency.change, { currency: "KES", expectedCurrency: "USD", rate: 130 });
    expect(result).toEqual({ converted: true });
    expect((await get(t, "shops", shopId))!.currency).toBe("KES");
    expect(await get(t, "products", dress)).toMatchObject({ price: 325_000, costPrice: 130_000 });
    expect((await get(t, "products", bag))!.price).toBe(1_300_000);
    expect((await get(t, "sales", saleId))!.discount).toEqual({ kind: "amount", value: 65_000 });
    expect((await get(t, "sales", percentSale))!.discount).toEqual({ kind: "percent", value: 20 });
    expect((await get(t, "discountCodes", codeId))!.discount).toEqual({ kind: "amount", value: 65_000 });
    const log = await t.run((ctx) => ctx.db.query("shopActivity").collect());
    expect(log.find((r) => r.kind === "shop.currencyChanged")?.details).toMatchObject({
      fromCurrency: "USD",
      toCurrency: "KES",
      rate: 130,
    });
  });

  test("without a rate only the currency changes", async () => {
    const t = newTest();
    const { me, shopId, dress } = await shop(t);
    expect(await me.mutation(api.shopCurrency.change, { currency: "KES", expectedCurrency: "USD" })).toEqual({ converted: false });
    expect((await get(t, "shops", shopId))!.currency).toBe("KES");
    expect((await get(t, "products", dress))!.price).toBe(2500);
    const log = await t.run((ctx) => ctx.db.query("shopActivity").collect());
    expect(log.find((r) => r.kind === "shop.currencyChanged")?.details?.rate).toBeUndefined();
  });

  test("recorded sales keep their own currency", async () => {
    const t = newTest();
    const { me, dress } = await shop(t);
    await t.run((ctx) => ctx.db.patch("products", dress, { pieces: undefined }));
    const id = await me.mutation(api.salesRecords.record, {
      productId: dress,
      quantity: 1,
      finalUnitPrice: 2500,
      source: "whatsapp",
      soldAt: NOW - 3_600_000,
      size: "M",
      color: "red",
    });
    await me.mutation(api.shopCurrency.change, { currency: "KES", expectedCurrency: "USD", rate: 130 });
    expect(await t.run((ctx) => ctx.db.get("salesRecords", id))).toMatchObject({ currency: "USD", finalUnitPrice: 2500, total: 2500 });
  });

  test("sales and reports are per currency, never summed", async () => {
    const t = newTest();
    const { me, dress } = await shop(t);
    await t.run((ctx) => ctx.db.patch("products", dress, { pieces: undefined }));
    const sale = (finalUnitPrice: number) =>
      me.mutation(api.salesRecords.record, {
        productId: dress,
        quantity: 1,
        finalUnitPrice,
        source: "whatsapp",
        soldAt: NOW - 3_600_000,
        size: "M",
        color: "red",
      });
    await sale(2500);
    await me.mutation(api.shopCurrency.change, { currency: "KES", expectedCurrency: "USD", rate: 130 });
    await sale(325_000);

    const now = await me.query(api.salesRecords.listMine, { now: Date.now() });
    expect(now).toMatchObject({ currency: "KES", currencies: ["KES", "USD"], totals: { count: 1, revenue: 325_000 } });
    const before = await me.query(api.salesRecords.listMine, { now: Date.now(), currency: "USD" });
    expect(before).toMatchObject({ currency: "USD", totals: { count: 1, revenue: 2500 } });
    expect(before.rows.map((r) => r.currency)).toEqual(["USD"]);

    const range = { now: Date.now(), from: "2026-11-01", to: "2026-11-30" };
    expect(await me.query(api.analytics.summary, range)).toMatchObject({
      currency: "KES",
      currencies: ["KES", "USD"],
      sales: { summary: { count: 1, revenue: 325_000 } },
    });
    expect(await me.query(api.analytics.summary, { ...range, currency: "USD" })).toMatchObject({
      currency: "USD",
      sales: { summary: { count: 1, revenue: 2500 } },
    });
  });

  test("public prices follow the new currency", async () => {
    const t = newTest();
    const { me } = await shop(t);
    await me.mutation(api.shopCurrency.change, { currency: "KES", expectedCurrency: "USD", rate: 130 });
    const page = await t.query(api.public.shopBySlug, { slug: "chez-amani" });
    expect(page).toMatchObject({ shop: { currency: "KES" } });
  });

  test("validation: same currency, unavailable currency, bad rate, stale view", async () => {
    const t = newTest();
    const { me } = await shop(t);
    await expect(me.mutation(api.shopCurrency.change, { currency: "USD", expectedCurrency: "USD" })).rejects.toThrow(/CURRENCY_SAME/);
    await expect(me.mutation(api.shopCurrency.change, { currency: "EUR", expectedCurrency: "USD" })).rejects.toThrow(/CURRENCY_NOT_AVAILABLE/);
    for (const rate of [0, -1, 1_000_000, 1.23456, Number.NaN]) {
      await expect(me.mutation(api.shopCurrency.change, { currency: "KES", expectedCurrency: "USD", rate })).rejects.toThrow(/CURRENCY_RATE_INVALID/);
    }
    await expect(me.mutation(api.shopCurrency.change, { currency: "KES", expectedCurrency: "KES" })).rejects.toThrow(/CURRENCY_STALE/);
  });

  test("a result above the highest price refuses everything", async () => {
    const t = newTest();
    const { me, shopId, dress } = await shop(t);
    await t.run((ctx) => ctx.db.patch("products", dress, { price: 90_000_000_000 }));
    await expect(me.mutation(api.shopCurrency.change, { currency: "KES", expectedCurrency: "USD", rate: 100 })).rejects.toThrow(/CURRENCY_RATE_INVALID/);
    expect((await get(t, "shops", shopId))!.currency).toBe("USD");
    expect((await get(t, "products", dress))!.price).toBe(90_000_000_000);
  });

  test("too many documents are refused", async () => {
    const t = newTest();
    const { me, shopId, dress } = await shop(t);
    await t.run(async (ctx) => {
      const product = (await ctx.db.get("products", dress))!;
      const { _id, _creationTime, ...copy } = product;
      void _id;
      void _creationTime;
      for (let i = 0; i < 1000; i++) await ctx.db.insert("products", copy);
    });
    await expect(me.mutation(api.shopCurrency.change, { currency: "KES", expectedCurrency: "USD", rate: 130 })).rejects.toThrow(/CURRENCY_TOO_LARGE/);
    expect((await get(t, "shops", shopId))!.currency).toBe("USD");
    // Without a conversion there's nothing to rewrite.
    await me.mutation(api.shopCurrency.change, { currency: "KES", expectedCurrency: "USD" });
  });

  test("never touches another shop", async () => {
    const t = newTest();
    const mine = await shop(t);
    const other = await shop(t, "other@shop.cd", "other-shop");
    await mine.me.mutation(api.shopCurrency.change, { currency: "KES", expectedCurrency: "USD", rate: 130 });
    expect((await get(t, "shops", other.shopId))!.currency).toBe("USD");
    expect((await get(t, "products", other.dress))!.price).toBe(2500);
    expect((await get(t, "sales", other.saleId))!.discount).toEqual({ kind: "amount", value: 500 });
  });

  test("converting twice back and forth stays close and valid", async () => {
    const t = newTest();
    const { me, dress } = await shop(t);
    await me.mutation(api.shopCurrency.change, { currency: "KES", expectedCurrency: "USD", rate: 130 });
    await me.mutation(api.shopCurrency.change, { currency: "USD", expectedCurrency: "KES", rate: 0.0077 });
    expect((await get(t, "products", dress))!.price).toBe(2503);
  });
});

describe("shopCurrency permissions", () => {
  async function teamShop(t: T, role: "manager" | "seller" | "editor" | "viewer") {
    const s = await shop(t);
    const { token } = await s.me.mutation(api.team.createInvite, { role, language: "en" });
    const userId = await insertUser(t, `${role}@team.cd`);
    await as(t, userId).mutation(api.team.acceptInvite, { token });
    return { ...s, member: as(t, userId) };
  }

  test("a Manager can switch; Seller, Editor and Viewer can't", async () => {
    const t = newTest();
    const { member, shopId } = await teamShop(t, "manager");
    await member.mutation(api.shopCurrency.change, { currency: "KES", expectedCurrency: "USD", rate: 130 });
    expect((await get(t, "shops", shopId))!.currency).toBe("KES");
    for (const role of ["seller", "editor", "viewer"] as const) {
      const t2 = newTest();
      const { member: m, shopId: id } = await teamShop(t2, role);
      await expect(m.mutation(api.shopCurrency.change, { currency: "KES", expectedCurrency: "USD" })).rejects.toThrow(/FORBIDDEN/);
      await expect(m.query(api.shopCurrency.preview, { currency: "KES", rate: 130 })).rejects.toThrow(/FORBIDDEN/);
      expect((await get(t2, "shops", id))!.currency).toBe("USD");
    }
  });

  test("signed-out and suspended shops are refused", async () => {
    const t = newTest();
    const { shopId } = await shop(t);
    await expect(t.mutation(api.shopCurrency.change, { currency: "KES", expectedCurrency: "USD" })).rejects.toThrow(/NOT_AUTHENTICATED/);
    const t2 = newTest();
    const s = await shop(t2);
    await t2.run((ctx) => ctx.db.patch("shops", s.shopId, { status: "suspended" }));
    await expect(s.me.mutation(api.shopCurrency.change, { currency: "KES", expectedCurrency: "USD" })).rejects.toThrow(/SHOP_SUSPENDED/);
    void shopId;
  });
});

describe("shopCurrency.preview", () => {
  test("counts what changes and shows old → new for a few products", async () => {
    const t = newTest();
    const { me } = await shop(t);
    const result = await me.query(api.shopCurrency.preview, { currency: "KES", rate: 130 });
    expect(result).toMatchObject({ from: "USD", products: 2, sales: 1, codes: 1, tooHigh: false });
    expect(result.sample).toEqual(
      expect.arrayContaining([
        { name: "Robe", from: 2500, to: 325_000 },
        { name: "Sac", from: 10_000, to: 1_300_000 },
      ]),
    );
  });
});
