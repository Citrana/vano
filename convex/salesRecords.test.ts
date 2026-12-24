import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import {
  as,
  builtInRoles,
  insertRole,
  insertUserWithRole,
  newTest,
  productArgs,
  sellerWithShop,
  setSubscription,
  storeFile,
  type T,
} from "./lib/test.utils";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 10, 19, 12);

async function businessShop(t: T, email = "amani@shop.cd", slug = "chez-amani") {
  const { userId, shopId } = await sellerWithShop(t, email, { slug });
  await setSubscription(t, shopId, { plan: "business", status: "active", periodEnd: NOW + 60 * DAY });
  const me = as(t, userId);
  // A dress with sizes and a colour; a plain bag with no options.
  const dress = await me.mutation(api.products.create, await productArgs(t, { name: "Robe", price: 2500 }));
  const bag = await me.mutation(api.products.create, await productArgs(t, { name: "Sac", price: 10_000, sizes: [], colors: [] }));
  // Untracked, like products saved before the count was required; tests
  // about counting set one with `products.update`.
  await t.run(async (ctx) => {
    for (const id of [dress, bag]) await ctx.db.patch("products", id, { pieces: undefined });
  });
  return { userId, shopId, me, dress, bag };
}

type Me = Awaited<ReturnType<typeof businessShop>>["me"];

function recordArgs(productId: Id<"products">, overrides: Record<string, unknown> = {}) {
  return {
    productId,
    quantity: 1,
    finalUnitPrice: 10_000,
    source: "whatsapp" as const,
    soldAt: NOW - HOUR,
    ...overrides,
  };
}

const dressSale = (productId: Id<"products">, overrides: Record<string, unknown> = {}) =>
  recordArgs(productId, { size: "M", color: "red", finalUnitPrice: 2500, ...overrides });

const recordRow = (t: T, id: Id<"salesRecords">) => t.run((ctx) => ctx.db.get("salesRecords", id));
const productRow = (t: T, id: Id<"products">) => t.run((ctx) => ctx.db.get("products", id));
const events = (t: T, productId: Id<"products">) =>
  t.run(async (ctx) =>
    (
      await ctx.db
        .query("productEvents")
        .withIndex("by_productId_and_at", (q) => q.eq("productId", productId))
        .collect()
    ).map((e) => e.kind),
  );
const list = (me: Me, extra: Record<string, unknown> = {}) =>
  me.query(api.salesRecords.listMine, { now: NOW, from: "2026-11-01", to: "2026-11-30", ...extra });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

describe("recorded sales: snapshot", () => {
  test("the product's cost price is copied into the sale and never changes after", async () => {
    const t = newTest();
    const { me, dress } = await businessShop(t);
    const id = await me.mutation(api.salesRecords.record, dressSale(dress, { quantity: 2 }));
    expect((await recordRow(t, id))!.unitCost).toBe(1500);
    await me.mutation(api.products.update, { productId: dress, ...(await productArgs(t, { name: "Robe", price: 2500, costPrice: 2000 })) });
    const record = (await recordRow(t, id))!;
    await me.mutation(api.salesRecords.update, {
      recordId: id,
      expectedVersion: record.version,
      quantity: 1,
      finalUnitPrice: 2400,
      soldAt: record.soldAt,
    });
    expect((await recordRow(t, id))!.unitCost).toBe(1500);
    // Private: not in the seller's list either (reports come later).
    const rows = await list(me);
    expect(JSON.stringify(rows)).not.toContain("unitCost");
    // A product saved before cost prices has none in its sale.
    await t.run((ctx) => ctx.db.patch("products", dress, { costPrice: undefined }));
    const older = await me.mutation(api.salesRecords.record, dressSale(dress));
    expect((await recordRow(t, older))!.unitCost).toBeUndefined();
  });

  test("a sale keeps the product as it was, whatever happens to it later", async () => {
    const t = newTest();
    const { me, dress } = await businessShop(t);
    const id = await me.mutation(api.salesRecords.record, dressSale(dress, { quantity: 2, finalUnitPrice: 2000 }));
    const before = await recordRow(t, id);
    const product = (await productRow(t, dress))!;
    expect(before).toMatchObject({
      productName: "Robe",
      photoId: product.imageIds[0],
      category: "clothes",
      size: "M",
      color: "red",
      currency: "USD",
      normalUnitPrice: 2500,
      finalUnitPrice: 2000,
      quantity: 2,
      total: 4000,
      discount: 1000,
      source: "whatsapp",
      status: "recorded",
      day: "2026-11-19",
    });

    // Rename, reprice and re-photograph: the sale doesn't move.
    const newPhoto = await storeFile(t);
    await me.mutation(api.products.update, {
      productId: dress,
      ...(await productArgs(t, { name: "Robe longue", price: 9900, imageIds: [newPhoto] })),
    });
    expect(await recordRow(t, id)).toMatchObject({ productName: "Robe", normalUnitPrice: 2500, photoId: product.imageIds[0] });
    // The old photo is kept for the sale (not deleted from storage).
    expect(await t.run((ctx) => ctx.db.system.get("_storage", product.imageIds[0]))).not.toBeNull();

    // Delete the product: the sale and its photo stay, the list still shows it.
    await me.mutation(api.products.remove, { productId: dress });
    expect(await recordRow(t, id)).toMatchObject({ productName: "Robe", total: 4000, status: "recorded" });
    expect(await t.run((ctx) => ctx.db.system.get("_storage", product.imageIds[0]))).not.toBeNull();
    const page = await list(me);
    expect(page.rows).toHaveLength(1);
    expect(page.rows[0]).toMatchObject({ productName: "Robe", total: 4000 });
    expect(page.rows[0].photoUrl).not.toBeNull();
    const details = await me.query(api.salesRecords.get, { recordId: id, now: NOW });
    expect(details).toMatchObject({ productExists: false, piecesTaken: null });
    expect(await events(t, dress)).toEqual(["sold", "deleted"]);
  });

  test("the offer is recomputed on the server: running sale, or the seller's code", async () => {
    const t = newTest();
    const { me, bag } = await businessShop(t);
    await me.mutation(api.sales.create, {
      name: "Soldes",
      discount: { kind: "percent", value: 20 },
      target: { kind: "shop", excludedIds: [] },
      endsAt: NOW + 2 * DAY,
      display: { countdown: true, badge: true, label: true },
      steepConfirmed: false,
    });
    const quote = await me.query(api.salesRecords.quote, { productId: bag, now: NOW });
    expect(quote).toMatchObject({ suggestedPrice: 8000, offer: { kind: "sale", percent: 20 }, pieces: null });

    await me.mutation(api.discountCodes.create, {
      code: "vip40",
      discount: { kind: "percent", value: 40 },
      target: { kind: "shop", excludedIds: [] },
      endsAt: NOW + 2 * DAY,
    });
    const withCode = await me.query(api.salesRecords.quote, { productId: bag, code: "vip40", now: NOW });
    expect(withCode).toMatchObject({ suggestedPrice: 6000, offer: { kind: "code", code: "VIP40", percent: 40 }, codeStatus: "applied" });
    const wrong = await me.query(api.salesRecords.quote, { productId: bag, code: "nope", now: NOW });
    expect(wrong).toMatchObject({ suggestedPrice: 8000, codeStatus: "invalid" });

    // The seller types a negotiated price; the offer is still remembered.
    const id = await me.mutation(api.salesRecords.record, recordArgs(bag, { code: "VIP40", finalUnitPrice: 5500 }));
    expect(await recordRow(t, id)).toMatchObject({
      offer: { kind: "code", code: "VIP40", percent: 40 },
      finalUnitPrice: 5500,
      discount: 4500,
    });
    // Recording never touches the product's real price or the code's uses.
    expect((await productRow(t, bag))!.price).toBe(10_000);
    const code = await t.run(async (ctx) => (await ctx.db.query("discountCodes").first())!);
    expect(code.uses).toBe(0);
  });

  test("options and values are checked again on the server", async () => {
    const t = newTest();
    const { me, dress, bag } = await businessShop(t);
    await expect(me.mutation(api.salesRecords.record, dressSale(dress, { size: undefined }))).rejects.toThrow(/SALES_RECORD_OPTION/);
    await expect(me.mutation(api.salesRecords.record, dressSale(dress, { size: "XXL" }))).rejects.toThrow(/SALES_RECORD_OPTION/);
    await expect(me.mutation(api.salesRecords.record, recordArgs(bag, { size: "M" }))).rejects.toThrow(/SALES_RECORD_OPTION/);
    await expect(me.mutation(api.salesRecords.record, recordArgs(bag, { quantity: 0 }))).rejects.toThrow(/SALES_RECORD_QUANTITY/);
    await expect(me.mutation(api.salesRecords.record, recordArgs(bag, { finalUnitPrice: 0 }))).rejects.toThrow(/SALES_RECORD_PRICE/);
    await expect(me.mutation(api.salesRecords.record, recordArgs(bag, { soldAt: NOW + DAY }))).rejects.toThrow(/SALES_RECORD_DATE/);
    await expect(me.mutation(api.salesRecords.record, recordArgs(bag, { customerPhone: "12" }))).rejects.toThrow(/SALES_RECORD_CUSTOMER/);
    await expect(me.mutation(api.salesRecords.record, recordArgs(bag, { timeZone: "Mars/Base" }))).rejects.toThrow(/TIME_ZONE_INVALID/);
    const id = await me.mutation(api.salesRecords.record, dressSale(dress, { size: "m", customerPhone: "0812 345 678", customerName: " Neema " }));
    expect(await recordRow(t, id)).toMatchObject({ size: "M", customerPhone: "+243812345678", customerName: "Neema" });
  });

  test("the day is in the shop's time zone; the first sale saves the browser's zone", async () => {
    const t = newTest();
    const { me, shopId, bag } = await businessShop(t);
    const lateUtc = Date.UTC(2026, 10, 18, 23, 30); // 00:30 on the 19th in Kinshasa
    const id = await me.mutation(api.salesRecords.record, recordArgs(bag, { soldAt: lateUtc, timeZone: "Africa/Kinshasa" }));
    expect(await recordRow(t, id)).toMatchObject({ day: "2026-11-19" });
    expect((await t.run((ctx) => ctx.db.get("shops", shopId)))!.timeZone).toBe("Africa/Kinshasa");
    // Once set, the browser's zone doesn't change it.
    await me.mutation(api.salesRecords.record, dressSale((await businessShopDress(t, shopId))!, { timeZone: "Asia/Tokyo" }));
    expect((await t.run((ctx) => ctx.db.get("shops", shopId)))!.timeZone).toBe("Africa/Kinshasa");
  });
});

async function businessShopDress(t: T, shopId: Id<"shops">) {
  return await t.run(async (ctx) => {
    const p = await ctx.db
      .query("products")
      .withIndex("by_shopId", (q) => q.eq("shopId", shopId))
      .collect();
    return p.find((x) => x.name === "Robe")?._id;
  });
}

describe("recorded sales: pieces in stock", () => {
  async function counted(t: T, me: Me, pieces: number, overrides: Record<string, unknown> = {}) {
    return await me.mutation(
      api.products.create,
      { ...(await productArgs(t, { name: "Sandales", price: 5000, sizes: [], colors: [], ...overrides })), pieces },
    );
  }
  const inbox = (t: T, userId: Id<"users">) => as(t, userId).query(api.notifications.inbox.latest, {});

  test("each sale takes its quantity; Few left at 3 or fewer", async () => {
    const t = newTest();
    const { me, userId } = await businessShop(t);
    const shoes = await counted(t, me, 6);
    expect(await productRow(t, shoes)).toMatchObject({ pieces: 6, soldOut: false });
    expect((await productRow(t, shoes))!.fewLeft).toBeUndefined();
    const id = await me.mutation(api.salesRecords.record, recordArgs(shoes, { quantity: 3, finalUnitPrice: 5000 }));
    expect(await productRow(t, shoes)).toMatchObject({ pieces: 3, fewLeft: true, soldOut: false });
    expect(await recordRow(t, id)).toMatchObject({ piecesTaken: 3, markedSoldOut: false });
    // Business has low-stock alerts: told once the count is down to a few.
    expect((await inbox(t, userId)).map((n) => n.data)).toEqual([{ type: "product.fewLeft", productId: shoes, name: "Sandales", pieces: 3 }]);
  });

  test("the last piece: Sold out, in the history, and the seller is told once", async () => {
    const t = newTest();
    const { me, userId } = await businessShop(t);
    const shoes = await counted(t, me, 1);
    expect(await me.query(api.salesRecords.quote, { productId: shoes, now: NOW })).toMatchObject({ pieces: 1 });
    const id = await me.mutation(api.salesRecords.record, recordArgs(shoes, { finalUnitPrice: 5000 }));
    const product = (await productRow(t, shoes))!;
    expect(product).toMatchObject({ pieces: 0, soldOut: true });
    expect(product.fewLeft).toBeUndefined();
    expect(await recordRow(t, id)).toMatchObject({ piecesTaken: 1, markedSoldOut: true });
    expect(await events(t, shoes)).toEqual(["sold", "soldOut"]);
    const rows = await inbox(t, userId);
    expect(rows.map((n) => n.data)).toEqual([{ type: "product.soldOut", productId: shoes, name: "Sandales" }]);
    // Sold out: no more sales until pieces are added.
    await expect(me.mutation(api.salesRecords.record, recordArgs(shoes, { finalUnitPrice: 5000 }))).rejects.toThrow(
      /SALES_RECORD_STOCK/,
    );
  });

  test("never more than what's left", async () => {
    const t = newTest();
    const { me } = await businessShop(t);
    const shoes = await counted(t, me, 2);
    await expect(me.mutation(api.salesRecords.record, recordArgs(shoes, { quantity: 3 }))).rejects.toThrow(/SALES_RECORD_STOCK/);
    expect((await productRow(t, shoes))!.pieces).toBe(2);
  });

  test("an edit takes or gives back the difference", async () => {
    const t = newTest();
    const { me, userId } = await businessShop(t);
    const shoes = await counted(t, me, 5);
    const id = await me.mutation(api.salesRecords.record, recordArgs(shoes, { quantity: 2 }));
    const edit = (version: number, quantity: number) =>
      me.mutation(api.salesRecords.update, { recordId: id, expectedVersion: version, finalUnitPrice: 5000, quantity, soldAt: NOW - HOUR });
    await edit(1, 1);
    expect((await productRow(t, shoes))!.pieces).toBe(4);
    await expect(edit(2, 6)).rejects.toThrow(/SALES_RECORD_STOCK/);
    await edit(2, 5);
    expect(await productRow(t, shoes)).toMatchObject({ pieces: 0, soldOut: true });
    expect(await recordRow(t, id)).toMatchObject({ piecesTaken: 5, markedSoldOut: true });
    expect((await inbox(t, userId)).map((n) => n.data.type)).toContain("product.soldOut");
  });

  test("reversing gives the pieces back and ends Sold out", async () => {
    const t = newTest();
    const { me } = await businessShop(t);
    const shoes = await counted(t, me, 2);
    const id = await me.mutation(api.salesRecords.record, recordArgs(shoes, { quantity: 2 }));
    expect(await me.query(api.salesRecords.get, { recordId: id, now: NOW })).toMatchObject({ piecesTaken: 2 });
    await me.mutation(api.salesRecords.reverse, { recordId: id, expectedVersion: 1 });
    expect(await productRow(t, shoes)).toMatchObject({ pieces: 2, soldOut: false, fewLeft: true, backInStock: true, restockedAt: NOW });
    expect(await events(t, shoes)).toEqual(["sold", "soldOut", "saleReversed", "backOnSale"]);
  });

  test("an untracked product doesn't change", async () => {
    const t = newTest();
    const { me, bag } = await businessShop(t);
    const id = await me.mutation(api.salesRecords.record, recordArgs(bag, { quantity: 5 }));
    expect(await productRow(t, bag)).toMatchObject({ soldOut: false });
    expect(await recordRow(t, id)).toMatchObject({ markedSoldOut: false });
    expect((await recordRow(t, id))!.piecesTaken).toBeUndefined();
    expect(await me.query(api.salesRecords.quote, { productId: bag, now: NOW })).toMatchObject({ pieces: null });
  });

  test("without stockManagement the count is kept but ignored", async () => {
    const t = newTest();
    const { me, shopId } = await businessShop(t);
    const shoes = await counted(t, me, 1);
    // The admin takes stock management off every plan (recording sales stays).
    await t.run(async (ctx) => {
      const { readPlanConfig, writePlanConfig } = await import("./lib/planConfig");
      const config = await readPlanConfig(ctx);
      const stock = config.features.stockManagement;
      await writePlanConfig(
        ctx,
        { plans: config.plans, features: { ...config.features, stockManagement: { ...stock, values: { free: false, pro: false, business: false, enterprise: false } } } },
        config.version,
        null,
      );
    });
    await me.mutation(api.salesRecords.record, recordArgs(shoes, { finalUnitPrice: 5000 }));
    expect(await productRow(t, shoes)).toMatchObject({ pieces: 1, soldOut: false });
    // The manual switch works again.
    await me.mutation(api.products.setSoldOut, { productId: shoes, soldOut: true });
    expect((await productRow(t, shoes))!.soldOut).toBe(true);
    // The count is still saved by the form (it's required), but doesn't drive the labels.
    await me.mutation(api.products.update, {
      productId: shoes,
      ...(await productArgs(t, { name: "Sandales", sizes: [], colors: [] })),
      pieces: 0,
      soldOut: false,
    });
    expect(await productRow(t, shoes)).toMatchObject({ pieces: 0, soldOut: false });
    expect(shopId).toBeTruthy();
  });
});

describe("product history", () => {
  test("switching sold out (switch or form) is recorded; repeating it isn't", async () => {
    const t = newTest();
    const { me, dress } = await businessShop(t);
    await me.mutation(api.products.setSoldOut, { productId: dress, soldOut: true });
    await me.mutation(api.products.setSoldOut, { productId: dress, soldOut: true });
    await me.mutation(api.products.update, { productId: dress, ...(await productArgs(t, { name: "Robe", soldOut: false })) });
    await me.mutation(api.products.update, { productId: dress, ...(await productArgs(t, { name: "Robe", soldOut: false })) });
    expect(await events(t, dress)).toEqual(["soldOut", "backOnSale"]);
    expect((await productRow(t, dress))!.backInStock).toBe(true);
    const history = await me.query(api.salesRecords.productHistory, { productId: dress, now: NOW });
    expect(history.events.map((e) => e.kind)).toEqual(["backOnSale", "soldOut"]);
  });
});

describe("recorded sales: edit and reverse", () => {
  test("edit recomputes the total, the discount and the day; stale versions are refused", async () => {
    const t = newTest();
    const { me, bag } = await businessShop(t);
    const id = await me.mutation(api.salesRecords.record, recordArgs(bag));
    await me.mutation(api.salesRecords.update, {
      recordId: id,
      expectedVersion: 1,
      finalUnitPrice: 9000,
      quantity: 3,
      soldAt: NOW - 3 * DAY,
    });
    expect(await recordRow(t, id)).toMatchObject({ total: 27_000, discount: 3000, quantity: 3, day: "2026-11-16", version: 2 });
    await expect(
      me.mutation(api.salesRecords.update, { recordId: id, expectedVersion: 1, finalUnitPrice: 1, quantity: 1, soldAt: NOW }),
    ).rejects.toThrow(/SALES_RECORD_STALE/);
    await expect(
      me.mutation(api.salesRecords.update, { recordId: id, expectedVersion: 2, finalUnitPrice: 1, quantity: 0, soldAt: NOW }),
    ).rejects.toThrow(/SALES_RECORD_QUANTITY/);
    expect(await events(t, bag)).toEqual(["sold", "saleEdited"]);
  });

  test("reverse: kept and listed, out of the totals, can't change again", async () => {
    const t = newTest();
    const { me, bag, dress } = await businessShop(t);
    await me.mutation(api.salesRecords.record, dressSale(dress, { finalUnitPrice: 2000 }));
    const id = await me.mutation(api.salesRecords.record, recordArgs(bag));
    await me.mutation(api.salesRecords.reverse, { recordId: id, expectedVersion: 1 });
    expect(await recordRow(t, id)).toMatchObject({ status: "reversed", reversedAt: NOW });

    const page = await list(me);
    expect(page.rows.map((r) => r.status).sort()).toEqual(["recorded", "reversed"]);
    expect(page.totals).toEqual({ count: 1, items: 1, revenue: 2000, discounts: 500 });

    await expect(me.mutation(api.salesRecords.reverse, { recordId: id, expectedVersion: 2 })).rejects.toThrow(/SALES_RECORD_REVERSED/);
    await expect(
      me.mutation(api.salesRecords.update, { recordId: id, expectedVersion: 2, finalUnitPrice: 1, quantity: 1, soldAt: NOW }),
    ).rejects.toThrow(/SALES_RECORD_REVERSED/);
  });

  test("an older sale that marked an untracked product sold out puts it back on sale", async () => {
    const t = newTest();
    const { me, bag } = await businessShop(t);
    const id = await me.mutation(api.salesRecords.record, recordArgs(bag));
    await me.mutation(api.products.setSoldOut, { productId: bag, soldOut: true });
    await t.run((ctx) => ctx.db.patch("salesRecords", id, { markedSoldOut: true }));
    await me.mutation(api.salesRecords.reverse, { recordId: id, expectedVersion: 1 });
    expect((await productRow(t, bag))!.soldOut).toBe(false);
  });
});

describe("recorded sales: the list", () => {
  test("days in the shop's zone (either bound), source, status, product, search, sort", async () => {
    const t = newTest();
    const { me, bag, dress } = await businessShop(t);
    await me.mutation(api.salesRecords.record, recordArgs(bag, { source: "instagram", customerName: "Neema", soldAt: NOW - 2 * HOUR }));
    await me.mutation(api.salesRecords.record, dressSale(dress, { source: "inPerson", soldAt: NOW - HOUR }));
    const old = await me.mutation(api.salesRecords.record, dressSale(dress, { soldAt: Date.UTC(2026, 9, 30, 12) }));

    const rows = async (args: Record<string, unknown>) => {
      const page = await me.query(api.salesRecords.listMine, { now: NOW, ...args });
      return page;
    };

    // Any date: every sale, newest first; `order: "asc"` flips it.
    expect((await rows({})).rows.map((r) => r.source)).toEqual(["inPerson", "instagram", "whatsapp"]);
    expect((await rows({ order: "asc" })).rows.map((r) => r.source)).toEqual(["whatsapp", "instagram", "inPerson"]);

    // Days: both bounds, or one alone.
    const november = await rows({ from: "2026-11-01", to: "2026-11-30" });
    expect(november.rows.map((r) => r.source)).toEqual(["inPerson", "instagram"]);
    expect(november.products.map((p) => p.name)).toEqual(["Robe", "Sac"]);
    expect(november.truncated).toBe(false);
    expect((await rows({ from: "2026-11-01" })).rows).toHaveLength(2);
    expect((await rows({ to: "2026-10-31" })).rows.map((r) => r._id)).toEqual([old]);

    const bySource = await rows({ source: "instagram" });
    expect(bySource.rows).toHaveLength(1);
    expect(bySource.totals.revenue).toBe(10_000);

    expect((await rows({ productId: dress })).rows).toHaveLength(2);
    expect((await rows({ search: "nee" })).rows.map((r) => r.customerName)).toEqual(["Neema"]);

    await me.mutation(api.salesRecords.reverse, { recordId: old, expectedVersion: 1 });
    expect((await rows({ status: "reversed" })).rows.map((r) => r._id)).toEqual([old]);
    const recorded = await rows({ status: "recorded" });
    expect(recorded.rows).toHaveLength(2);
    expect(recorded.totals.count).toBe(2);

    await expect(rows({ from: "2026-12-01", to: "2026-11-01" })).rejects.toThrow(/SALES_RECORD_INVALID/);
    await expect(rows({ from: "yesterday" })).rejects.toThrow(/SALES_RECORD_INVALID/);
  });
});

describe("recorded sales: every plan", () => {
  async function shopOn(t: T, plan: "free" | "pro" | "business", email = "amani@shop.cd", slug = "chez-amani") {
    const { userId, shopId } = await sellerWithShop(t, email, { slug });
    await setSubscription(
      t,
      shopId,
      plan === "free" ? { plan: "free", status: "free" } : { plan, status: "active", periodEnd: NOW + 60 * DAY },
    );
    const me = as(t, userId);
    const shoes = await me.mutation(api.products.create, { ...(await productArgs(t, { name: "Sandales", price: 5000, sizes: [], colors: [] })), pieces: 5 });
    return { userId, shopId, me, shoes };
  }
  const inbox = (t: T, userId: Id<"users">) => as(t, userId).query(api.notifications.inbox.latest, {});

  test("Free records, edits and undoes; stock goes down and comes back; Few left follows", async () => {
    const t = newTest();
    const { me, shoes, userId } = await shopOn(t, "free");
    const id = await me.mutation(api.salesRecords.record, recordArgs(shoes, { quantity: 2, finalUnitPrice: 4000 }));
    expect(await productRow(t, shoes)).toMatchObject({ pieces: 3, fewLeft: true });
    await me.mutation(api.salesRecords.update, { recordId: id, expectedVersion: 1, finalUnitPrice: 6000, quantity: 1, soldAt: NOW });
    expect(await productRow(t, shoes)).toMatchObject({ pieces: 4 });
    await me.mutation(api.salesRecords.reverse, { recordId: id, expectedVersion: 2 });
    expect(await productRow(t, shoes)).toMatchObject({ pieces: 5 });
    // Free has no low-stock alerts.
    expect(await inbox(t, userId)).toEqual([]);
  });

  test("the price is open (lower or higher) and the sale keeps its price and currency", async () => {
    const t = newTest();
    const { me, shopId, shoes } = await shopOn(t, "free");
    const low = await me.mutation(api.salesRecords.record, recordArgs(shoes, { finalUnitPrice: 100 }));
    const high = await me.mutation(api.salesRecords.record, recordArgs(shoes, { finalUnitPrice: 99_999 }));
    expect(await recordRow(t, low)).toMatchObject({ finalUnitPrice: 100, normalUnitPrice: 5000, currency: "USD", discount: 4900 });
    expect(await recordRow(t, high)).toMatchObject({ finalUnitPrice: 99_999, discount: 0 });
    await t.run(async (ctx) => {
      await ctx.db.patch("shops", shopId, { currency: "KES" });
      await ctx.db.patch("products", shoes, { price: 7 });
    });
    expect(await recordRow(t, low)).toMatchObject({ finalUnitPrice: 100, normalUnitPrice: 5000, currency: "USD" });
  });

  test("never below zero: the warning is the server's SALES_RECORD_STOCK", async () => {
    const t = newTest();
    const { me, shoes } = await shopOn(t, "free");
    await expect(me.mutation(api.salesRecords.record, recordArgs(shoes, { quantity: 6, finalUnitPrice: 5000 }))).rejects.toThrow(/SALES_RECORD_STOCK/);
    expect(await productRow(t, shoes)).toMatchObject({ pieces: 5 });
  });

  test("deleting the product keeps its sales", async () => {
    const t = newTest();
    const { me, shoes } = await shopOn(t, "free");
    const id = await me.mutation(api.salesRecords.record, recordArgs(shoes, { finalUnitPrice: 5000 }));
    await me.mutation(api.products.remove, { productId: shoes });
    const page = await list(me);
    expect(page.rows.map((r) => r._id)).toEqual([id]);
  });

  test("Free sees the last 2 months; older sales are kept, hidden and locked; Pro sees everything", async () => {
    const t = newTest();
    const { me, shopId, shoes } = await shopOn(t, "free");
    const old = await me.mutation(api.salesRecords.record, recordArgs(shoes, { finalUnitPrice: 5000, soldAt: Date.UTC(2026, 7, 10) }));
    const recent = await me.mutation(api.salesRecords.record, recordArgs(shoes, { finalUnitPrice: 5000, soldAt: Date.UTC(2026, 9, 5) }));
    const all = await me.query(api.salesRecords.listMine, { now: NOW });
    expect(all.rows.map((r) => r._id)).toEqual([recent]);
    expect(all).toMatchObject({ hiddenOlder: true, historyMonths: 2 });
    expect(all.totals.count).toBe(1);
    expect(await me.query(api.salesRecords.get, { recordId: old, now: NOW })).toBeNull();
    await expect(me.mutation(api.salesRecords.reverse, { recordId: old, expectedVersion: 1 })).rejects.toThrow(/SALES_HISTORY_LOCKED/);
    await expect(
      me.mutation(api.salesRecords.update, { recordId: old, expectedVersion: 1, finalUnitPrice: 1, quantity: 1, soldAt: NOW }),
    ).rejects.toThrow(/SALES_HISTORY_LOCKED/);
    expect(await recordRow(t, old)).toMatchObject({ status: "recorded" });
    await setSubscription(t, shopId, { plan: "pro", status: "active", periodEnd: NOW + DAY });
    const pro = await me.query(api.salesRecords.listMine, { now: NOW });
    expect(pro.rows).toHaveLength(2);
    expect(pro.hiddenOlder).toBe(false);
  });

  test("who recorded a sale is only shown with salesAttribution (Business)", async () => {
    const t = newTest();
    const free = await shopOn(t, "free");
    await free.me.mutation(api.salesRecords.record, recordArgs(free.shoes, { finalUnitPrice: 5000 }));
    expect((await list(free.me)).rows[0].recordedBy).toBeNull();
    const biz = await shopOn(t, "business", "bea@shop.cd", "chez-bea");
    await biz.me.mutation(api.salesRecords.record, recordArgs(biz.shoes, { finalUnitPrice: 5000 }));
    expect((await list(biz.me)).rows[0].recordedBy).toBeTruthy();
  });

  test("the note is private to ownCustomers.view and limited to 200 characters", async () => {
    const t = newTest();
    const { me, shoes } = await shopOn(t, "free");
    const id = await me.mutation(api.salesRecords.record, recordArgs(shoes, { finalUnitPrice: 5000, note: "  Pays Friday  " }));
    expect(await recordRow(t, id)).toMatchObject({ note: "Pays Friday" });
    expect((await list(me)).rows[0].note).toBe("Pays Friday");
    await expect(me.mutation(api.salesRecords.record, recordArgs(shoes, { finalUnitPrice: 5000, note: "x".repeat(201) }))).rejects.toThrow(
      /SALES_RECORD_NOTE/,
    );
  });
});

describe("recorded sales: returns and refunds (Business)", () => {
  test("a partial return restocks, shows what is left, and blocks edits", async () => {
    const t = newTest();
    const { me, dress, bag } = await businessShop(t);
    const shoes = await me.mutation(api.products.create, { ...(await productArgs(t, { name: "Sandales", price: 5000, sizes: [], colors: [] })), pieces: 5 });
    const id = await me.mutation(api.salesRecords.record, recordArgs(shoes, { quantity: 3, finalUnitPrice: 5000 }));
    expect(await productRow(t, shoes)).toMatchObject({ pieces: 2 });
    await me.mutation(api.salesRecords.refund, { recordId: id, expectedVersion: 1, quantity: 1, amount: 5000, restock: true });
    expect(await productRow(t, shoes)).toMatchObject({ pieces: 3 });
    expect(await recordRow(t, id)).toMatchObject({ refundedQuantity: 1, refundedAmount: 5000, piecesTaken: 2, version: 2 });
    const page = await list(me);
    expect(page.rows[0]).toMatchObject({ netQuantity: 2, netTotal: 10_000, quantity: 3, total: 15_000 });
    expect(page.totals).toMatchObject({ count: 1, items: 2, revenue: 10_000 });
    await expect(
      me.mutation(api.salesRecords.update, { recordId: id, expectedVersion: 2, finalUnitPrice: 1, quantity: 1, soldAt: NOW }),
    ).rejects.toThrow(/SALES_RECORD_REFUNDED/);
    // Undoing gives back only what is still out (the returned piece is already back).
    await me.mutation(api.salesRecords.reverse, { recordId: id, expectedVersion: 2 });
    expect(await productRow(t, shoes)).toMatchObject({ pieces: 5 });
    expect(await events(t, shoes)).toContain("saleRefunded");
    expect([dress, bag]).toHaveLength(2);
  });

  test("without restock the pieces stay out; bad quantities and amounts are refused; a full return counts as no sale", async () => {
    const t = newTest();
    const { me } = await businessShop(t);
    const shoes = await me.mutation(api.products.create, { ...(await productArgs(t, { name: "Sandales", price: 5000, sizes: [], colors: [] })), pieces: 5 });
    const id = await me.mutation(api.salesRecords.record, recordArgs(shoes, { quantity: 2, finalUnitPrice: 5000 }));
    const base = { recordId: id, restock: false };
    await expect(me.mutation(api.salesRecords.refund, { ...base, expectedVersion: 1, quantity: 3, amount: 0 })).rejects.toThrow(/SALES_RECORD_REFUND/);
    await expect(me.mutation(api.salesRecords.refund, { ...base, expectedVersion: 1, quantity: 1, amount: 10_001 })).rejects.toThrow(/SALES_RECORD_REFUND/);
    await expect(me.mutation(api.salesRecords.refund, { ...base, expectedVersion: 9, quantity: 1, amount: 1 })).rejects.toThrow(/SALES_RECORD_STALE/);
    await me.mutation(api.salesRecords.refund, { ...base, expectedVersion: 1, quantity: 2, amount: 10_000 });
    expect(await productRow(t, shoes)).toMatchObject({ pieces: 3 });
    expect((await list(me)).totals).toMatchObject({ count: 0, items: 0, revenue: 0 });
    await expect(me.mutation(api.salesRecords.refund, { ...base, expectedVersion: 2, quantity: 1, amount: 0 })).rejects.toThrow(/SALES_RECORD_REFUND/);
  });

  test("Free and Pro can't refund; another shop's sale is NOT_FOUND", async () => {
    const t = newTest();
    const a = await businessShop(t);
    const id = await a.me.mutation(api.salesRecords.record, recordArgs(a.bag));
    const refundArgs = { recordId: id, expectedVersion: 1, quantity: 1, amount: 0, restock: false };
    for (const plan of ["pro", "free"] as const) {
      await setSubscription(t, a.shopId, plan === "free" ? { plan, status: "free" } : { plan, status: "active", periodEnd: NOW + DAY });
      await expect(a.me.mutation(api.salesRecords.refund, refundArgs)).rejects.toThrow(/PLAN_FEATURE_LOCKED/);
    }
    const b = await businessShop(t, "bea@shop.cd", "chez-bea");
    await expect(b.me.mutation(api.salesRecords.refund, refundArgs)).rejects.toThrow(/NOT_FOUND/);
  });
});

describe("sales insights (Pro) and customers (Business)", () => {
  test("insights: Free is locked; Pro gets totals by day / week / month, best sellers and profit from cost prices", async () => {
    const t = newTest();
    const { me, shopId, bag } = await businessShop(t);
    await t.run((ctx) => ctx.db.patch("products", bag, { costPrice: 6000 }));
    await me.mutation(api.salesRecords.record, recordArgs(bag, { quantity: 2, finalUnitPrice: 10_000, soldAt: Date.UTC(2026, 10, 3, 9) }));
    await me.mutation(api.salesRecords.record, recordArgs(bag, { finalUnitPrice: 9000, soldAt: Date.UTC(2026, 10, 12, 9) }));
    const args = { now: NOW, from: "2026-11-01", to: "2026-11-30" };
    for (const plan of ["pro", "business"] as const) {
      await setSubscription(t, shopId, { plan, status: "active", periodEnd: NOW + DAY });
      const out = await me.query(api.salesInsights.summary, args);
      if (out.locked) throw new Error("locked");
      expect(out.summary).toMatchObject({ count: 2, items: 3, revenue: 29_000 });
      // (10000-6000)*2 + (9000-6000)
      expect(out).toMatchObject({ profit: 11_000, profitUnknown: 0 });
      expect(out.byDay.map((d) => d.key)).toEqual(["2026-11-03", "2026-11-12"]);
      expect(out.byWeek.map((d) => d.key)).toEqual(["2026-11-02", "2026-11-09"]);
      expect(out.byMonth).toEqual([{ key: "2026-11", revenue: 29_000, sales: 2, items: 3 }]);
      expect(out.topByRevenue[0]).toMatchObject({ name: "Sac", items: 3 });
    }
    await setSubscription(t, shopId, { plan: "free", status: "free" });
    expect(await me.query(api.salesInsights.summary, args)).toEqual({ locked: true });
  });

  test("customers: Business only, grouped by phone, after returns", async () => {
    const t = newTest();
    const { me, shopId, bag } = await businessShop(t);
    await me.mutation(api.salesRecords.record, recordArgs(bag, { customerName: "Neema", customerPhone: "+243 812 345 678" }));
    await me.mutation(api.salesRecords.record, recordArgs(bag, { customerName: "Neema K.", customerPhone: "+243812345678", soldAt: NOW - 2 * HOUR }));
    await me.mutation(api.salesRecords.record, recordArgs(bag));
    const out = await me.query(api.customers.list, {});
    if (out.locked) throw new Error("locked");
    expect(out.customers).toHaveLength(1);
    expect(out.customers[0]).toMatchObject({ name: "Neema", orders: 2, items: 2, spent: 20_000 });
    await setSubscription(t, shopId, { plan: "pro", status: "active", periodEnd: NOW + DAY });
    expect(await me.query(api.customers.list, {})).toEqual({ locked: true });
  });
});


describe("recorded sales: ownership and permissions", () => {
  test("another seller's sale or product is NOT_FOUND / null", async () => {
    const t = newTest();
    const amani = await businessShop(t);
    const bea = await businessShop(t, "bea@shop.cd", "bea-bags");
    const id = await amani.me.mutation(api.salesRecords.record, recordArgs(amani.bag));
    await expect(bea.me.mutation(api.salesRecords.record, recordArgs(amani.bag))).rejects.toThrow(/NOT_FOUND/);
    await expect(
      bea.me.mutation(api.salesRecords.update, { recordId: id, expectedVersion: 1, finalUnitPrice: 1, quantity: 1, soldAt: NOW }),
    ).rejects.toThrow(/NOT_FOUND/);
    await expect(bea.me.mutation(api.salesRecords.reverse, { recordId: id, expectedVersion: 1 })).rejects.toThrow(/NOT_FOUND/);
    expect(await bea.me.query(api.salesRecords.get, { recordId: id, now: NOW })).toBeNull();
    await expect(bea.me.query(api.salesRecords.quote, { productId: amani.bag, now: NOW })).rejects.toThrow(/NOT_FOUND/);
    const beaList = await list(bea.me);
    expect(beaList.rows).toEqual([]);
  });

  test("signed out and suspended shops are refused", async () => {
    const t = newTest();
    const { me, shopId, bag } = await businessShop(t);
    await expect(t.mutation(api.salesRecords.record, recordArgs(bag))).rejects.toThrow(/NOT_AUTHENTICATED/);
    await expect(t.query(api.salesRecords.listMine, { now: NOW, from: "2026-11-01", to: "2026-11-30" })).rejects.toThrow(/NOT_AUTHENTICATED/);
    await t.run((ctx) => ctx.db.patch("shops", shopId, { status: "suspended" }));
    await expect(me.mutation(api.salesRecords.record, recordArgs(bag))).rejects.toThrow(/SHOP_SUSPENDED/);
  });

  test("customer details only with ownCustomers.view; recording needs ownSales.manage", async () => {
    const t = newTest();
    const { userId, me, bag } = await businessShop(t);
    const id = await me.mutation(api.salesRecords.record, recordArgs(bag, { customerName: "Neema", customerPhone: "+243812345678" }));
    expect(await me.query(api.salesRecords.get, { recordId: id, now: NOW })).toMatchObject({ customerName: "Neema", customerPhone: "+243812345678" });

    await builtInRoles(t);
    const helper = await insertRole(t, "Helper", ["ownShop.manage", "ownProducts.manage", "ownSales.manage"]);
    await t.run((ctx) => ctx.db.patch("users", userId, { roleId: helper }));
    expect(await me.query(api.salesRecords.get, { recordId: id, now: NOW })).toMatchObject({ customerName: null, customerPhone: null });
    const page = await list(me, { search: "neema" });
    expect(page.rows).toEqual([]);
    expect(page.canSeeCustomers).toBe(false);

    const noSales = await insertRole(t, "Catalog", ["ownShop.manage", "ownProducts.manage"]);
    await t.run((ctx) => ctx.db.patch("users", userId, { roleId: noSales }));
    await expect(me.mutation(api.salesRecords.record, recordArgs(bag))).rejects.toThrow(/FORBIDDEN/);
    await expect(list(me)).rejects.toThrow(/FORBIDDEN/);
    expect(insertUserWithRole).toBeTypeOf("function");
  });
});
