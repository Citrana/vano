import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { TeamRole } from "./lib/team";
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

async function shop(t: T, plan: "free" | "pro" | "business" = "business", email = "amani@shop.cd", slug = "chez-amani") {
  const { userId, shopId } = await sellerWithShop(t, email, { slug });
  await setSubscription(t, shopId, { plan, status: "active", periodEnd: NOW + 60 * DAY });
  return { userId, shopId, me: as(t, userId) };
}

type Me = Awaited<ReturnType<typeof shop>>["me"];

async function product(t: T, me: Me, pieces = 10, name = "Sandales") {
  return await me.mutation(api.products.create, { ...(await productArgs(t, { name, price: 5000, sizes: [], colors: [] })), pieces });
}
const row = (t: T, id: Id<"products">) => t.run((ctx) => ctx.db.get("products", id));
const sale = (productId: Id<"products">, quantity = 1, soldAt = NOW - 3_600_000) => ({
  productId,
  quantity,
  finalUnitPrice: 5000,
  source: "whatsapp" as const,
  soldAt,
});
const overviewRow = async (me: Me, id: Id<"products">) => (await me.query(api.stock.overview, { now: NOW })).rows.find((r) => r._id === id)!;

/** A person who joined the owner's shop with `role` (Business, teams on). */
async function member(t: T, owner: Me, role: TeamRole) {
  const { token } = await owner.mutation(api.team.createInvite, { role, language: "en" });
  const userId = await insertUser(t, `${role}@team.cd`);
  await as(t, userId).mutation(api.team.acceptInvite, { token });
  return as(t, userId);
}

describe("stock: add, adjust, balances", () => {
  test("add stock raises what is left and 'left of'; the history keeps change and balance", async () => {
    const t = newTest();
    const { me } = await shop(t);
    const id = await product(t, me, 10);
    await me.mutation(api.stock.add, { productId: id, quantity: 5, note: "  New batch  " });
    expect(await overviewRow(me, id)).toMatchObject({ left: 15, leftOf: 15, sold: 0, status: "available" });
    const history = await me.query(api.stock.history, { productId: id, now: NOW });
    expect(history.rows).toMatchObject([{ kind: "restocked", change: 5, balance: 15, note: "New batch" }]);
    const activity = await t.run((ctx) => ctx.db.query("shopActivity").collect());
    expect(activity.find((a) => a.kind === "stock.added")).toMatchObject({ details: { quantity: 5 }, targetLabel: "Sandales" });
  });

  test("adding to a sold-out product puts it back on sale", async () => {
    const t = newTest();
    const { me } = await shop(t);
    const id = await product(t, me, 1);
    await me.mutation(api.salesRecords.record, sale(id));
    expect(await row(t, id)).toMatchObject({ pieces: 0, soldOut: true });
    await me.mutation(api.stock.add, { productId: id, quantity: 4 });
    expect(await row(t, id)).toMatchObject({ pieces: 4, soldOut: false, backInStock: true });
  });

  test("adjust sets the count with a reason, never below zero; needs a reason", async () => {
    const t = newTest();
    const { me } = await shop(t);
    const id = await product(t, me, 10);
    await me.mutation(api.stock.adjust, { productId: id, count: 7, reason: "Two damaged" });
    expect((await me.query(api.stock.history, { productId: id, now: NOW })).rows[0]).toMatchObject({
      kind: "corrected",
      change: -3,
      balance: 7,
      note: "Two damaged",
    });
    await expect(me.mutation(api.stock.adjust, { productId: id, count: -1, reason: "x" })).rejects.toThrow(/STOCK_INVALID/);
    await expect(me.mutation(api.stock.adjust, { productId: id, count: 2.5, reason: "x" })).rejects.toThrow(/STOCK_INVALID/);
    await expect(me.mutation(api.stock.adjust, { productId: id, count: 3, reason: "   " })).rejects.toThrow(/STOCK_REASON_REQUIRED/);
    await expect(me.mutation(api.stock.add, { productId: id, quantity: 0 })).rejects.toThrow(/STOCK_INVALID/);
    await expect(me.mutation(api.stock.add, { productId: id, quantity: 100_000 })).rejects.toThrow(/STOCK_INVALID/);
    expect((await row(t, id))!.pieces).toBe(7);
    const activity = await t.run((ctx) => ctx.db.query("shopActivity").collect());
    expect(activity.find((a) => a.kind === "stock.adjusted")).toMatchObject({ details: { fromPieces: 10, toPieces: 7, reason: "Two damaged" } });
  });

  test("sales, undo and edits keep the balance and the sold counters", async () => {
    const t = newTest();
    const { me } = await shop(t);
    const id = await product(t, me, 24);
    const first = await me.mutation(api.salesRecords.record, sale(id, 3));
    await me.mutation(api.salesRecords.record, sale(id, 2));
    expect(await overviewRow(me, id)).toMatchObject({ left: 19, leftOf: 24, sold: 5, lastSoldAt: NOW - 3_600_000 });
    await me.mutation(api.salesRecords.reverse, { recordId: first, expectedVersion: 1 });
    expect(await overviewRow(me, id)).toMatchObject({ left: 22, leftOf: 24, sold: 2 });
    await me.mutation(api.stock.add, { productId: id, quantity: 6 });
    expect(await overviewRow(me, id)).toMatchObject({ left: 28, leftOf: 30, sold: 2 });
    const rows = (await me.query(api.stock.history, { productId: id, now: NOW })).rows;
    expect(rows.map((r) => [r.kind, r.change, r.balance])).toEqual([
      ["restocked", 6, 28],
      ["saleReversed", 3, 22],
      ["sold", -2, 19],
      ["sold", -3, 21],
    ]);
    expect(rows[1].sale).toMatchObject({ _id: first });
    // Editing a sale's quantity moves the difference.
    const second = rows[2].sale!._id;
    await me.mutation(api.salesRecords.update, {
      recordId: second,
      expectedVersion: 1,
      quantity: 4,
      finalUnitPrice: 5000,
      soldAt: NOW - 3_600_000,
    });
    expect(await overviewRow(me, id)).toMatchObject({ left: 26, sold: 4 });
  });

  test("a count typed in the product form is logged as a correction", async () => {
    const t = newTest();
    const { me } = await shop(t);
    const id = await product(t, me, 10);
    await me.mutation(api.salesRecords.record, sale(id, 2));
    await me.mutation(api.products.update, { productId: id, ...(await productArgs(t, { name: "Sandales", price: 5000, sizes: [], colors: [] })), pieces: 20 });
    // The counters survive the form's save.
    expect(await overviewRow(me, id)).toMatchObject({ left: 20, sold: 2, leftOf: 22 });
    const rows = (await me.query(api.stock.history, { productId: id, now: NOW })).rows;
    expect(rows[0]).toMatchObject({ kind: "corrected", change: 12, balance: 20 });
  });
});

describe("stock: overview", () => {
  test("statuses, counts, totals and the per-product running-low level", async () => {
    const t = newTest();
    const { me } = await shop(t);
    const a = await product(t, me, 20, "Alpha");
    const b = await product(t, me, 3, "Bravo");
    const c = await product(t, me, 1, "Charlie");
    await me.mutation(api.salesRecords.record, sale(c));
    await me.mutation(api.stock.setLowAt, { productId: a, lowAt: 25 });
    const o = await me.query(api.stock.overview, { now: NOW });
    expect(Object.fromEntries(o.rows.map((r) => [r.name, r.status]))).toEqual({ Alpha: "runningLow", Bravo: "runningLow", Charlie: "soldOut" });
    expect(o.counts).toEqual({ all: 3, available: 0, runningLow: 2, soldOut: 1, noCount: 0, notSelling: 0 });
    expect(o.units).toBe(23);
    expect(o.value).toBe(23 * 5000);
    // Default level is 3, and 0 turns it off.
    await me.mutation(api.stock.setLowAt, { productId: a, lowAt: 0 });
    expect((await overviewRow(me, a)).status).toBe("available");
    expect((await overviewRow(me, b)).lowAt).toBe(3);
    await expect(me.mutation(api.stock.setLowAt, { productId: a, lowAt: -1 })).rejects.toThrow(/STOCK_INVALID/);
    await expect(me.mutation(api.stock.setLowAt, { productId: a, lowAt: 1000 })).rejects.toThrow(/STOCK_INVALID/);
  });

  test("a product with no count yet is listed, never totalled; adjusting sets its first count", async () => {
    const t = newTest();
    const { me, shopId } = await shop(t);
    const id = await product(t, me, 4);
    await t.run((ctx) => ctx.db.patch("products", id, { pieces: undefined }));
    const o = await me.query(api.stock.overview, { now: NOW });
    expect(o.rows[0]).toMatchObject({ status: "noCount", left: null, leftOf: null });
    expect(o.units).toBe(0);
    await me.mutation(api.stock.adjust, { productId: id, count: 6, reason: "First count" });
    expect(await overviewRow(me, id)).toMatchObject({ left: 6, status: "available" });
    expect(shopId).toBeTruthy();
  });

  test("the CSV export is a Pro feature", async () => {
    const t = newTest();
    const free = await shop(t, "free", "free@shop.cd", "free-shop");
    const pro = await shop(t, "pro", "pro@shop.cd", "pro-shop");
    expect((await free.me.query(api.stock.overview, { now: NOW })).canExport).toBe(false);
    expect((await pro.me.query(api.stock.overview, { now: NOW })).canExport).toBe(true);
  });

  test("another shop's product is NOT_FOUND and nothing leaks", async () => {
    const t = newTest();
    const mine = await shop(t);
    const other = await shop(t, "business", "other@shop.cd", "autre-shop");
    const id = await product(t, other.me, 5);
    expect((await mine.me.query(api.stock.overview, { now: NOW })).rows).toEqual([]);
    await expect(mine.me.mutation(api.stock.add, { productId: id, quantity: 1 })).rejects.toThrow(/NOT_FOUND/);
    await expect(mine.me.mutation(api.stock.adjust, { productId: id, count: 1, reason: "x" })).rejects.toThrow(/NOT_FOUND/);
    await expect(mine.me.mutation(api.stock.setLowAt, { productId: id, lowAt: 1 })).rejects.toThrow(/NOT_FOUND/);
    await expect(mine.me.query(api.stock.history, { productId: id, now: NOW })).rejects.toThrow(/NOT_FOUND/);
  });

  test("signed-out callers are refused", async () => {
    const t = newTest();
    await expect(t.query(api.stock.overview, { now: NOW })).rejects.toThrow();
  });
});

describe("stock: roles", () => {
  test("Manager and Editor add and adjust; Seller and Viewer only view; value is for owner and Manager", async () => {
    const t = newTest();
    const { me: owner } = await shop(t);
    const id = await product(t, owner, 10);
    const manager = await member(t, owner, "manager");
    const editor = await member(t, owner, "editor");
    const seller = await member(t, owner, "seller");
    const viewer = await member(t, owner, "viewer");

    await manager.mutation(api.stock.add, { productId: id, quantity: 1 });
    await editor.mutation(api.stock.adjust, { productId: id, count: 5, reason: "Count" });
    for (const who of [seller, viewer]) {
      await expect(who.mutation(api.stock.add, { productId: id, quantity: 1 })).rejects.toThrow(/FORBIDDEN/);
      await expect(who.mutation(api.stock.adjust, { productId: id, count: 1, reason: "x" })).rejects.toThrow(/FORBIDDEN/);
      await expect(who.mutation(api.stock.setLowAt, { productId: id, lowAt: 2 })).rejects.toThrow(/FORBIDDEN/);
      expect((await who.query(api.stock.overview, { now: NOW })).rows).toHaveLength(1);
    }
    expect((await owner.query(api.stock.overview, { now: NOW })).value).toBe(5 * 5000);
    expect((await manager.query(api.stock.overview, { now: NOW })).value).toBe(5 * 5000);
    for (const who of [editor, seller, viewer]) expect((await who.query(api.stock.overview, { now: NOW })).value).toBeNull();
  });
});

describe("stock: history window", () => {
  test("Free sees the last 2 months; older moves are kept", async () => {
    const t = newTest();
    const { me } = await shop(t, "free");
    const id = await product(t, me, 10);
    await me.mutation(api.stock.add, { productId: id, quantity: 1 });
    await t.run(async (ctx) => {
      await ctx.db.insert("productEvents", {
        shopId: (await ctx.db.get("products", id))!.shopId,
        productId: id,
        productName: "Sandales",
        kind: "restocked",
        at: NOW - 120 * DAY,
        change: 4,
        balance: 14,
      });
    });
    const free = await me.query(api.stock.history, { productId: id, now: NOW });
    expect(free.rows).toHaveLength(1);
    expect(free.historyMonths).toBe(2);
    expect((await t.run((ctx) => ctx.db.query("productEvents").collect())).length).toBeGreaterThanOrEqual(2);
  });
});

describe("migrations:stockTotalsV1", () => {
  test("fills the counters from recorded sales and is safe to run again", async () => {
    const t = newTest();
    const { me } = await shop(t);
    const id = await product(t, me, 20);
    const a = await me.mutation(api.salesRecords.record, sale(id, 3, NOW - 5 * DAY));
    await me.mutation(api.salesRecords.record, sale(id, 2, NOW - 2 * DAY));
    await me.mutation(api.salesRecords.reverse, { recordId: a, expectedVersion: 1 });
    await t.run((ctx) => ctx.db.patch("products", id, { soldPieces: undefined, lastSoldAt: undefined }));
    await t.mutation(internal.migrations.stockTotalsV1, {});
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await row(t, id)).toMatchObject({ soldPieces: 2, lastSoldAt: NOW - 2 * DAY });
    expect(await t.query(internal.migrations.stockTotalsV1Status, {})).toMatchObject({ status: "done" });
    expect(await t.mutation(internal.migrations.stockTotalsV1, {})).toBe("already_done");
  });
});

describe("stock: not selling", () => {
  // A second past the day: stored creation times carry a fraction of a millisecond.
  const later = (days: number) => NOW + days * DAY + 1000;
  const view = (me: Me, days: number) => me.query(api.stock.overview, { now: later(days) });

  test("a never-sold product ages from when it was added; a fresh sale starts it again", async () => {
    const t = newTest();
    const { me } = await shop(t);
    const old = await product(t, me, 10, "Old");
    const sold = await product(t, me, 10, "Sold");
    vi.setSystemTime(later(50));
    await me.mutation(api.salesRecords.record, sale(sold, 1, later(50) - 3_600_000));
    const o = await view(me, 70);
    const rows = Object.fromEntries(o.rows.map((r) => [r.name, r]));
    expect(rows.Old).toMatchObject({ ageDays: 70, inShopDays: 70, notSelling: true });
    // Sold 20 days ago: still selling, though it was added 70 days ago.
    expect(rows.Sold).toMatchObject({ ageDays: 20, inShopDays: 70, notSelling: false });
    expect(o.counts.notSelling).toBe(1);
    expect(old).toBeDefined();
  });

  test("sold-out products never count; products with no count do; chips are cumulative bands", async () => {
    const t = newTest();
    const { me } = await shop(t);
    const out = await product(t, me, 1, "Out");
    await me.mutation(api.salesRecords.record, sale(out, 1, NOW - 3_600_000));
    const noCount = await product(t, me, 5, "Older");
    await t.run((ctx) => ctx.db.patch("products", noCount, { pieces: undefined }));
    await product(t, me, 5, "Plain");
    const o = await view(me, 400);
    expect(o.rows.find((r) => r.name === "Out")).toMatchObject({ status: "soldOut", notSelling: false });
    expect(o.rows.find((r) => r.name === "Older")).toMatchObject({ status: "noCount", notSelling: true });
    expect(o.counts.notSelling).toBe(2);
    expect(o.bands).toEqual({ "30d": 2, "60d": 2, "3m": 2, "6m": 2, "1y": 2 });
    expect((await view(me, 100)).bands).toEqual({ "30d": 2, "60d": 2, "3m": 2, "6m": 0, "1y": 0 });
    expect((await view(me, 29)).counts.notSelling).toBe(0);
  });

  test("the tied-up value is for owner and Manager only, on every plan; selling prices of what is left", async () => {
    const t = newTest();
    const { me: owner } = await shop(t);
    await product(t, owner, 4, "Old");
    const manager = await member(t, owner, "manager");
    const editor = await member(t, owner, "editor");
    expect((await view(owner, 60)).tiedUp).toEqual({ count: 1, value: 4 * 5000 });
    expect((await view(manager, 60)).tiedUp).toEqual({ count: 1, value: 4 * 5000 });
    expect((await view(editor, 60)).tiedUp).toBeNull();
    expect((await view(editor, 60)).counts.notSelling).toBe(1);
    const free = await shop(t, "free", "free@shop.cd", "chez-free");
    await product(t, free.me, 2, "Old");
    const o = await view(free.me, 60);
    expect(o).toMatchObject({ canSell: false, tiedUp: { count: 1, value: 2 * 5000 } });
    expect((await view(owner, 60)).canSell).toBe(true);
  });

  test("Put on sale uses the Offers rules: Editor can, Seller can't, Free is locked", async () => {
    const t = newTest();
    const { me: owner } = await shop(t);
    const id = await product(t, owner, 4, "Old");
    const offer = (productId: Id<"products">) => ({
      name: "Clearance",
      discount: { kind: "percent" as const, value: 20 },
      target: { kind: "products" as const, productIds: [productId] },
      endsAt: NOW + 14 * DAY,
      display: { countdown: true, badge: true, label: false },
      steepConfirmed: false,
    });
    const editor = await member(t, owner, "editor");
    const seller = await member(t, owner, "seller");
    await editor.mutation(api.sales.create, offer(id));
    await expect(seller.mutation(api.sales.create, offer(id))).rejects.toThrow(/FORBIDDEN/);
    const free = await shop(t, "free", "free@shop.cd", "chez-free");
    const freeId = await product(t, free.me, 4, "Old");
    await expect(free.me.mutation(api.sales.create, offer(freeId))).rejects.toThrow(/PLAN_FEATURE_LOCKED/);
    // Someone else's product is not found.
    await expect(editor.mutation(api.sales.create, offer(freeId))).rejects.toThrow(/NOT_FOUND/);
  });
});
