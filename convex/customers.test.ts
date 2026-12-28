import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { as, insertUser, newTest, productArgs, sellerWithShop, setSubscription, type T } from "./lib/test.utils";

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
    expect(list.customers.map((c) => [c.name, c.phone]).sort()).toContainEqual(["Neema K.", "+243812000000"]);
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

describe("customers: insights, details and notes", () => {
  async function setup(plan: "business" | "free" = "free") {
    const t = newTest();
    const s = await shopWithBag(t, "amani@shop.cd", "chez-amani", plan);
    await s.me.mutation(api.salesRecords.record, sale(s.bag, { customerName: "Neema", customerPhone: "0812345678", size: undefined }));
    await s.me.mutation(api.salesRecords.record, sale(s.bag, { customerName: "Neema", customerPhone: "0812345678", soldAt: NOW - 3 * DAY }));
    const [neema] = await rows(t);
    return { t, ...s, neema };
  }
  async function memberOf(t: T, shopId: Id<"shops">, role: "manager" | "seller") {
    const userId = await insertUser(t, `${role}@team.cd`);
    await t.run((ctx) => ctx.db.insert("shopMembers", { shopId, userId, role, status: "active", invitedBy: userId, joinedAt: NOW }));
    return as(t, userId);
  }

  test("the list works on the free plan and carries the first purchase", async () => {
    const { me } = await setup();
    const list = await me.query(api.customers.list, {});
    expect(list.canInsights).toBe(true);
    expect(list.customers).toHaveLength(1);
    expect(list.customers[0]).toMatchObject({ orders: 2, firstAt: NOW - 3 * DAY, lastAt: NOW - HOUR });
  });

  test("a Seller team member sees the name and phone only", async () => {
    const { t, shopId } = await setup("business");
    const seller = await memberOf(t, shopId, "seller");
    const list = await seller.query(api.customers.list, {});
    expect(list.canInsights).toBe(false);
    expect(list.customers[0]).toMatchObject({ name: "Neema", phone: "+243812345678", orders: 0, spent: 0, lastAt: 0, lastProduct: "" });
  });

  test("details: totals, lines and Usually buys; reversed sales are left out", async () => {
    const { me, neema, bag } = await setup();
    const reversed = await me.mutation(api.salesRecords.record, sale(bag, { customerId: neema._id }));
    await me.mutation(api.salesRecords.reverse, { recordId: reversed, expectedVersion: 1 });
    const d = await me.query(api.customers.details, { customerId: neema._id });
    expect(d.lines).toHaveLength(2);
    expect(d.byCurrency).toHaveLength(1);
    expect(d.byCurrency[0]).toMatchObject({ purchases: 2, items: 2, spent: 20_000 });
    expect(d.byCurrency[0].usually?.typicalSpend).toBe(10_000);
    expect(d.note).toBe("");
  });

  test("details: Seller role is refused, another shop's customer is NOT_FOUND", async () => {
    const { t, shopId, neema } = await setup("business");
    const seller = await memberOf(t, shopId, "seller");
    await expect(seller.query(api.customers.details, { customerId: neema._id })).rejects.toThrow(/FORBIDDEN/);
    const other = await shopWithBag(t, "b@shop.cd", "boutique-b");
    await expect(other.me.query(api.customers.details, { customerId: neema._id })).rejects.toThrow(/NOT_FOUND/);
  });

  test("setNote saves, clears, limits to 500 and logs without the text", async () => {
    const { t, me, neema } = await setup();
    await me.mutation(api.customers.setNote, { customerId: neema._id, note: "  Prefers delivery  " });
    expect((await me.query(api.customers.details, { customerId: neema._id })).note).toBe("Prefers delivery");
    await expect(me.mutation(api.customers.setNote, { customerId: neema._id, note: "x".repeat(501) })).rejects.toThrow(/CUSTOMER_NOTE_TOO_LONG/);
    await me.mutation(api.customers.setNote, { customerId: neema._id, note: "x".repeat(500) });
    await me.mutation(api.customers.setNote, { customerId: neema._id, note: "   " });
    expect((await rows(t))[0].note).toBeUndefined();
    const log = await t.run((ctx) => ctx.db.query("shopActivity").collect());
    const edits = log.filter((a) => a.kind === "customer.noteEdited");
    expect(edits).toHaveLength(3);
    expect(JSON.stringify(edits)).not.toContain("delivery");
  });

  test("setNote: Seller role and other shops are refused; editing the customer keeps the note", async () => {
    const { t, me, shopId, neema } = await setup("business");
    const seller = await memberOf(t, shopId, "seller");
    await expect(seller.mutation(api.customers.setNote, { customerId: neema._id, note: "hi" })).rejects.toThrow(/FORBIDDEN/);
    const other = await shopWithBag(t, "b@shop.cd", "boutique-b");
    await expect(other.me.mutation(api.customers.setNote, { customerId: neema._id, note: "hi" })).rejects.toThrow(/NOT_FOUND/);
    await me.mutation(api.customers.setNote, { customerId: neema._id, note: "keep" });
    await me.mutation(api.customers.update, { customerId: neema._id, name: "Neema K." });
    expect((await rows(t))[0].note).toBe("keep");
  });
});
