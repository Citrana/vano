import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { as, newTest, productArgs, sellerWithShop, setSubscription, type T } from "./lib/test.utils";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 10, 19, 12);

async function shopWithBag(t: T, email = "amani@shop.cd", slug = "chez-amani", plan: "business" | "free" = "free") {
  const { userId, shopId } = await sellerWithShop(t, email, { slug });
  if (plan === "business") await setSubscription(t, shopId, { plan: "business", status: "active", periodEnd: NOW + 60 * DAY });
  const me = as(t, userId);
  const bag = await me.mutation(api.products.create, await productArgs(t, { name: "Sac", price: 10_000, sizes: [], colors: [] }));
  await t.run((ctx) => ctx.db.patch("products", bag, { pieces: undefined }));
  return { me, shopId, bag };
}

const sale = (productId: Id<"products">, extra: Record<string, unknown> = {}) => ({
  productId,
  quantity: 1,
  finalUnitPrice: 10_000,
  source: "whatsapp" as const,
  soldAt: NOW - HOUR,
  ...extra,
});
const rows = (t: T) => t.run((ctx) => ctx.db.query("customers").collect());

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

describe("customers: recording reuses the same person", () => {
  test("the same phone is one customer; the first typed name stays", async () => {
    const t = newTest();
    const { me, bag } = await shopWithBag(t);
    await me.mutation(api.salesRecords.record, sale(bag, { customerName: "Neema", customerPhone: "0812 345 678" }));
    await me.mutation(api.salesRecords.record, sale(bag, { customerName: "Other", customerPhone: "+243812345678" }));
    const all = await rows(t);
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ name: "Neema", phone: "+243812345678" });
  });

  test("name-only customers are found by name; no customer without name or phone", async () => {
    const t = newTest();
    const { me, bag } = await shopWithBag(t);
    await me.mutation(api.salesRecords.record, sale(bag, { customerName: "Neema" }));
    await me.mutation(api.salesRecords.record, sale(bag, { customerName: " neema " }));
    await me.mutation(api.salesRecords.record, sale(bag));
    expect(await rows(t)).toHaveLength(1);
  });

  test("a picked customer is linked; another shop's customer is NOT_FOUND", async () => {
    const t = newTest();
    const a = await shopWithBag(t);
    const b = await shopWithBag(t, "b@shop.cd", "boutique-b");
    await a.me.mutation(api.salesRecords.record, sale(a.bag, { customerName: "Neema", customerPhone: "0812345678" }));
    const [found] = await a.me.query(api.customers.search, { q: "nee" });
    const id = await a.me.mutation(api.salesRecords.record, sale(a.bag, { customerId: found._id }));
    expect((await t.run((ctx) => ctx.db.get("salesRecords", id)))!.customerId).toBe(found._id);
    await expect(b.me.mutation(api.salesRecords.record, sale(b.bag, { customerId: found._id }))).rejects.toThrow(/NOT_FOUND/);
  });
});

describe("customers.search", () => {
  test("matches name (accents ignored) and phone digits, newest first, on the free plan", async () => {
    const t = newTest();
    const { me, bag } = await shopWithBag(t);
    await me.mutation(api.salesRecords.record, sale(bag, { customerName: "Zoé", customerPhone: "0812345678" }));
    vi.setSystemTime(NOW + HOUR);
    await me.mutation(api.salesRecords.record, sale(bag, { customerName: "Neema", customerPhone: "0999111222" }));
    expect((await me.query(api.customers.search, { q: "zoe" })).map((c) => c.name)).toEqual(["Zoé"]);
    expect((await me.query(api.customers.search, { q: "0999 111" })).map((c) => c.name)).toEqual(["Neema"]);
    expect((await me.query(api.customers.search, { q: "" })).map((c) => c.name)).toEqual(["Neema", "Zoé"]);
    expect(await me.query(api.customers.search, { q: "nobody" })).toEqual([]);
  });

  test("never returns another shop's customers", async () => {
    const t = newTest();
    const a = await shopWithBag(t);
    const b = await shopWithBag(t, "b@shop.cd", "boutique-b");
    await a.me.mutation(api.salesRecords.record, sale(a.bag, { customerName: "Neema" }));
    expect(await b.me.query(api.customers.search, { q: "neema" })).toEqual([]);
  });

  test("signed-out callers are refused", async () => {
    const t = newTest();
    await shopWithBag(t);
    await expect(t.query(api.customers.search, { q: "" })).rejects.toThrow();
  });
});

describe("customers.update", () => {
  async function setup() {
    const t = newTest();
    const s = await shopWithBag(t, "amani@shop.cd", "chez-amani", "business");
    await s.me.mutation(api.salesRecords.record, sale(s.bag, { customerName: "Neema", customerPhone: "0812345678" }));
    await s.me.mutation(api.salesRecords.record, sale(s.bag, { customerName: "Zoe", customerPhone: "0999111222" }));
    const [zoe, neema] = await rows(t).then((r) => [r.find((c) => c.name === "Zoe")!, r.find((c) => c.name === "Neema")!]);
    return { t, ...s, zoe, neema };
  }

  test("changes the name and phone everywhere and logs it", async () => {
    const { t, me, neema } = await setup();
    await me.mutation(api.customers.update, { customerId: neema._id, name: "Neema K.", phone: "0812 000 000" });
    const list = await me.query(api.customers.list, {});
    expect(list.locked ? [] : list.customers.map((c) => [c.name, c.phone]).sort()).toContainEqual(["Neema K.", "+243812000000"]);
    const sales = await me.query(api.salesRecords.listMine, { now: NOW, from: "2026-11-01", to: "2026-11-30", search: "k." });
    expect(sales.rows).toHaveLength(1);
    expect(sales.rows[0]).toMatchObject({ customerName: "Neema K.", customerPhone: "+243812000000" });
    const activity = await t.run((ctx) => ctx.db.query("shopActivity").collect());
    expect(activity.some((a) => a.kind === "customer.updated")).toBe(true);
  });

  test("a phone another customer has is refused; keeping your own is fine", async () => {
    const { me, neema, zoe } = await setup();
    await expect(me.mutation(api.customers.update, { customerId: neema._id, name: "Neema", phone: zoe.phone })).rejects.toThrow(/CUSTOMER_PHONE_TAKEN/);
    await me.mutation(api.customers.update, { customerId: neema._id, name: "Neema 2", phone: neema.phone });
  });

  test("checks the values and needs a name or a phone", async () => {
    const { me, neema } = await setup();
    await expect(me.mutation(api.customers.update, { customerId: neema._id, name: "N", phone: "12" })).rejects.toThrow(/SALES_RECORD_CUSTOMER/);
    await expect(me.mutation(api.customers.update, { customerId: neema._id, name: "x".repeat(61) })).rejects.toThrow(/SALES_RECORD_CUSTOMER/);
    await expect(me.mutation(api.customers.update, { customerId: neema._id, name: " ", phone: "" })).rejects.toThrow(/SALES_RECORD_CUSTOMER/);
  });

  test("another shop's customer is NOT_FOUND", async () => {
    const t = newTest();
    const a = await shopWithBag(t);
    const b = await shopWithBag(t, "b@shop.cd", "boutique-b");
    await a.me.mutation(api.salesRecords.record, sale(a.bag, { customerName: "Neema" }));
    const [c] = await rows(t);
    await expect(b.me.mutation(api.customers.update, { customerId: c._id, name: "Hacked" })).rejects.toThrow(/NOT_FOUND/);
  });
});

describe("migrations:customersV1", () => {
  test("links old sales by phone then name, leaves the legacy fields, and can run twice", async () => {
    const t = newTest();
    const { me, shopId, bag } = await shopWithBag(t);
    const a = await me.mutation(api.salesRecords.record, sale(bag));
    const b = await me.mutation(api.salesRecords.record, sale(bag));
    const c = await me.mutation(api.salesRecords.record, sale(bag));
    await t.run(async (ctx) => {
      await ctx.db.patch("salesRecords", a, { customerName: "Neema", customerPhone: "+243812345678" });
      await ctx.db.patch("salesRecords", b, { customerName: "Neema B", customerPhone: "+243812345678" });
      await ctx.db.patch("salesRecords", c, { customerName: "Zoe" });
    });
    expect(await rows(t)).toHaveLength(0);
    await t.mutation(internal.migrations.customersV1, {});
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const all = await rows(t);
    expect(all).toHaveLength(2);
    expect(all.every((x) => x.shopId === shopId)).toBe(true);
    const [ra, rb, rc] = await Promise.all([a, b, c].map((id) => t.run((ctx) => ctx.db.get("salesRecords", id))));
    expect(ra!.customerId).toBe(rb!.customerId);
    expect(rc!.customerId).not.toBe(ra!.customerId);
    expect(ra!.customerName).toBe("Neema");
    expect(await t.mutation(internal.migrations.customersV1, {})).toBe("already_done");
    expect(await t.query(internal.migrations.customersV1Status, {})).toMatchObject({ status: "done" });
  });
});
