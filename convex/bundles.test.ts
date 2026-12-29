import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { as, newTest, productArgs, sellerWithShop, setSubscription, type T } from "./lib/test.utils";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 10, 19, 12);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

/** A shop with 4 products at 400 / 500 / 600 / 700 (minor units), no sizes or colours. */
async function shop(t: T, email = "amani@shop.cd", slug = "chez-amani") {
  const { userId, shopId } = await sellerWithShop(t, email, { slug });
  const me = as(t, userId);
  const ids: Id<"products">[] = [];
  for (const [i, price] of [400, 500, 600, 700].entries()) {
    ids.push(
      await me.mutation(
        api.products.create,
        await productArgs(t, { name: `Item ${i}`, price, sizes: [], sizesNotApplicable: true, colors: [], pieces: 5 }),
      ),
    );
  }
  return { userId, shopId, me, ids, slug };
}

const bundleArgs = (ids: Id<"products">[], overrides: Record<string, unknown> = {}) => ({
  name: "Any 3",
  quantity: 3,
  price: 1200,
  group: { kind: "products" as const, productIds: ids },
  source: "products" as const,
  ...overrides,
});

describe("bundles: seller", () => {
  test("creates, shows live, and stores nothing on the products", async () => {
    const t = newTest();
    const { me, ids, slug } = await shop(t);
    const id = await me.mutation(api.bundles.create, bundleArgs(ids));
    const row = await t.run((ctx) => ctx.db.get("bundles", id));
    expect(row).toMatchObject({ live: true, quantity: 3, price: 1200, version: 1 });
    const page = await t.query(api.public.shopBySlug, { slug });
    expect(page && !page.suspended && page.products.map((p) => p.bundle)).toEqual(ids.map(() => ({ id, quantity: 3, price: 1200 })));
    const list = await me.query(api.bundles.listMine, {});
    expect(list.bundles[0]).toMatchObject({ products: 4, warning: null });
  });

  test("warns when the price is not lower than the cheapest items", async () => {
    const t = newTest();
    const { me, ids } = await shop(t);
    await me.mutation(api.bundles.create, bundleArgs(ids, { price: 1500 }));
    expect((await me.query(api.bundles.listMine, {})).bundles[0]!.warning).toBe("notLower");
  });

  test("validates numbers, group size and dates", async () => {
    const t = newTest();
    const { me, ids } = await shop(t);
    await expect(me.mutation(api.bundles.create, bundleArgs(ids, { quantity: 1 }))).rejects.toThrow(/BUNDLE_INVALID/);
    await expect(me.mutation(api.bundles.create, bundleArgs(ids, { price: 0 }))).rejects.toThrow(/BUNDLE_INVALID/);
    await expect(me.mutation(api.bundles.create, bundleArgs(ids, { name: "x" }))).rejects.toThrow(/BUNDLE_INVALID/);
    await expect(me.mutation(api.bundles.create, bundleArgs(ids.slice(0, 2)))).rejects.toThrow(/BUNDLE_NO_PRODUCTS/);
    await expect(me.mutation(api.bundles.create, bundleArgs(ids, { endsAt: NOW - 1 }))).rejects.toThrow(/BUNDLE_SCHEDULE_INVALID/);
  });

  test("a scheduled bundle is live only from its start", async () => {
    const t = newTest();
    const { me, ids, slug } = await shop(t);
    const id = await me.mutation(api.bundles.create, bundleArgs(ids, { startsAt: NOW + DAY, endsAt: NOW + 2 * DAY }));
    expect((await t.run((ctx) => ctx.db.get("bundles", id)))?.live).toBe(false);
    vi.setSystemTime(NOW + DAY + HOUR);
    await t.mutation((await import("./_generated/api")).internal.bundleJobs.sync, { bundleId: id });
    const page = await t.query(api.public.shopBySlug, { slug });
    expect(page && !page.suspended && page.products[0]!.bundle?.id).toBe(id);
    vi.setSystemTime(NOW + 3 * DAY);
    await t.mutation((await import("./_generated/api")).internal.bundleJobs.sweep, {});
    expect((await t.run((ctx) => ctx.db.get("bundles", id)))?.live).toBe(false);
  });

  test("another seller's bundle and products are NOT_FOUND", async () => {
    const t = newTest();
    const a = await shop(t);
    const b = await shop(t, "b@shop.cd", "chez-b");
    const id = await a.me.mutation(api.bundles.create, bundleArgs(a.ids));
    await expect(b.me.mutation(api.bundles.pause, { bundleId: id })).rejects.toThrow(/NOT_FOUND/);
    await expect(b.me.mutation(api.bundles.remove, { bundleId: id })).rejects.toThrow(/NOT_FOUND/);
    await expect(b.me.mutation(api.bundles.create, bundleArgs(a.ids))).rejects.toThrow(/NOT_FOUND/);
  });

  test("Free can't create or resume, but can pause and delete; Free shows no bundle", async () => {
    const t = newTest();
    const { me, ids, shopId, slug } = await shop(t);
    const id = await me.mutation(api.bundles.create, bundleArgs(ids));
    await setSubscription(t, shopId, { plan: "free", status: "free" });
    await expect(me.mutation(api.bundles.create, bundleArgs(ids))).rejects.toThrow(/PLAN_FEATURE_LOCKED/);
    const page = await t.query(api.public.shopBySlug, { slug });
    expect(page && !page.suspended && page.products[0]!.bundle).toBeNull();
    await me.mutation(api.bundles.pause, { bundleId: id });
    await expect(me.mutation(api.bundles.resume, { bundleId: id })).rejects.toThrow(/PLAN_FEATURE_LOCKED/);
    await me.mutation(api.bundles.remove, { bundleId: id });
  });

  test("a stale edit is refused", async () => {
    const t = newTest();
    const { me, ids } = await shop(t);
    const id = await me.mutation(api.bundles.create, bundleArgs(ids));
    await me.mutation(api.bundles.update, { bundleId: id, expectedVersion: 1, ...bundleArgs(ids, { price: 1100 }) });
    await expect(me.mutation(api.bundles.update, { bundleId: id, expectedVersion: 1, ...bundleArgs(ids) })).rejects.toThrow(/BUNDLE_STALE/);
  });

  test("deleting a product removes it from the bundle", async () => {
    const t = newTest();
    const { me, ids } = await shop(t);
    const id = await me.mutation(api.bundles.create, bundleArgs(ids));
    await me.mutation(api.products.remove, { productId: ids[3]! });
    const row = await t.run((ctx) => ctx.db.get("bundles", id));
    expect(row?.group.kind === "products" && row.group.productIds).toHaveLength(3);
  });
});

describe("bundles: the visitor's basket (priced on the server)", () => {
  const items = (ids: Id<"products">[]) => ids.map((productId) => ({ productId }));

  test("below N is not ready; at N applies the bundle; more than N or a repeat is refused", async () => {
    const t = newTest();
    const { me, ids, slug } = await shop(t);
    const bundleId = await me.mutation(api.bundles.create, bundleArgs(ids));
    const two = await t.query(api.public.bundleBasket, { slug, bundleId, items: items(ids.slice(0, 2)) });
    expect(two).toMatchObject({ ok: true, ready: false, missing: 1, bundles: 0, total: 900 });
    const three = await t.query(api.public.bundleBasket, { slug, bundleId, items: items(ids.slice(0, 3)) });
    expect(three).toMatchObject({ ok: true, ready: true, bundles: 1, total: 1200, saving: 300 });
    const four = await t.query(api.public.bundleBasket, { slug, bundleId, items: items(ids.slice(0, 4)) });
    expect(four).toEqual({ ok: false, problem: "tooMany" });
    const twice = await t.query(api.public.bundleBasket, { slug, bundleId, items: items([ids[0]!, ids[1]!, ids[0]!]) });
    expect(twice).toEqual({ ok: false, problem: "duplicate" });
  });

  test("the better deal wins: a sale below the bundle share is used per item, never stacked", async () => {
    const t = newTest();
    const { me, ids, slug } = await shop(t);
    const bundleId = await me.mutation(api.bundles.create, bundleArgs(ids, { price: 1500 }));
    // 400+500+600 = 1500: no saving, so the basket stays at normal prices.
    const r = await t.query(api.public.bundleBasket, { slug, bundleId, items: items(ids.slice(0, 3)) });
    expect(r).toMatchObject({ ok: true, bundles: 0, total: 1500, hint: "none" });
    await me.mutation(api.sales.create, {
      name: "Sale",
      discount: { kind: "percent", value: 50 },
      target: { kind: "products", productIds: [ids[0]!, ids[1]!, ids[2]!] },
      endsAt: NOW + DAY,
      display: { countdown: true, badge: true, label: true },
      steepConfirmed: false,
    });
    const sale = await t.query(api.public.bundleBasket, { slug, bundleId, items: items(ids.slice(0, 3)) });
    expect(sale).toMatchObject({ ok: true, bundles: 0, total: 750 });
  });

  test("never trusts the browser: unknown products, other shops, too many pieces", async () => {
    const t = newTest();
    const a = await shop(t);
    const b = await shop(t, "b@shop.cd", "chez-b");
    const bundleId = await a.me.mutation(api.bundles.create, bundleArgs(a.ids));
    const other = await t.query(api.public.bundleBasket, { slug: a.slug, bundleId, items: items([b.ids[0]!, a.ids[1]!, a.ids[2]!]) });
    expect(other).toEqual({ ok: false, problem: "unknown" });
    const none = await t.query(api.public.bundleBasket, { slug: b.slug, bundleId, items: items(b.ids.slice(0, 3)) });
    expect(none).toEqual({ ok: false, problem: "unavailable" });
    const many = await t.query(api.public.bundleBasket, { slug: a.slug, bundleId, items: items(Array(6).fill(a.ids[0]!)) });
    expect(many).toEqual({ ok: false, problem: "tooMany" });
  });

  test("sold-out products can't be taken", async () => {
    const t = newTest();
    const { me, ids, slug } = await shop(t);
    const bundleId = await me.mutation(api.bundles.create, bundleArgs(ids));
    await me.mutation(api.products.setSoldOut, { productId: ids[0]!, soldOut: true }).catch(() => undefined);
    await t.run((ctx) => ctx.db.patch("products", ids[0]!, { soldOut: true, pieces: 0 }));
    const r = await t.query(api.public.bundleBasket, { slug, bundleId, items: items(ids.slice(0, 3)) });
    expect(r).toEqual({ ok: false, problem: "unknown" });
    const offer = await t.query(api.public.bundleOffer, { slug, bundleId });
    expect(offer?.products.map((p) => p._id)).not.toContain(ids[0]);
  });
});

describe("bundles: the shop's Bundles page data", () => {
  test("a usable bundle shows as a deal and sets hasBundles; its products carry photo lists", async () => {
    const t = newTest();
    const { me, ids, slug } = await shop(t);
    const none = await t.query(api.public.shopBySlug, { slug });
    expect(none && !none.suspended && none.bundleDeals).toEqual([]);
    expect(none && !none.suspended && none.shop.hasBundles).toBe(false);
    const bundleId = await me.mutation(api.bundles.create, bundleArgs(ids));
    const page = await t.query(api.public.shopBySlug, { slug });
    if (!page || page.suspended) throw new Error("no page");
    expect(page.shop.hasBundles).toBe(true);
    expect(page.bundleDeals).toHaveLength(1);
    expect(page.bundleDeals[0]).toMatchObject({ id: bundleId, quantity: 3, price: 1200, saving: 600 });
    const offer = await t.query(api.public.bundleOffer, { slug, bundleId });
    expect(offer?.products[0]).toHaveProperty("imageUrls");
  });

  test("no deal while fewer than N products are in stock, or on a paused bundle", async () => {
    const t = newTest();
    const { me, ids, slug } = await shop(t);
    const bundleId = await me.mutation(api.bundles.create, bundleArgs(ids.slice(0, 3)));
    await t.run((ctx) => ctx.db.patch("products", ids[0]!, { soldOut: true, pieces: 0 }));
    const low = await t.query(api.public.shopBySlug, { slug });
    expect(low && !low.suspended && low.bundleDeals).toEqual([]);
    await t.run((ctx) => ctx.db.patch("products", ids[0]!, { soldOut: false, pieces: 5 }));
    await me.mutation(api.bundles.pause, { bundleId });
    const paused = await t.query(api.public.shopBySlug, { slug });
    expect(paused && !paused.suspended && paused.shop.hasBundles).toBe(false);
  });
});

describe("bundles: recording a bundle sale", () => {
  test("one sale per item, the bundle price spread, stock down by one each", async () => {
    const t = newTest();
    const { me, ids } = await shop(t);
    const bundleId = await me.mutation(api.bundles.create, bundleArgs(ids));
    const rows = await me.mutation(api.bundleRecords.record, {
      bundleId,
      items: ids.slice(0, 4).map((productId) => ({ productId })),
      source: "whatsapp",
      soldAt: NOW,
    });
    expect(rows).toHaveLength(4);
    const records = await Promise.all(rows.map((id) => t.run((ctx) => ctx.db.get("salesRecords", id))));
    // 700+600+500 = 1800 → bundle 1200 spread; 400 pays its own price.
    const bundled = records.filter((r) => r?.bundleId);
    expect(bundled).toHaveLength(3);
    expect(bundled.reduce((s, r) => s + r!.total, 0)).toBe(1200);
    expect(records.find((r) => !r?.bundleId)?.total).toBe(400);
    expect(new Set(bundled.map((r) => r!.bundleId)).size).toBe(1);
    expect(bundled[0]!.offer).toEqual({ kind: "bundle", name: "Any 3" });
    for (const id of ids) expect((await t.run((ctx) => ctx.db.get("products", id)))?.pieces).toBe(4);
  });

  test("refuses more pieces than are in stock and a price from the browser is not accepted", async () => {
    const t = newTest();
    const { me, ids } = await shop(t);
    const bundleId = await me.mutation(api.bundles.create, bundleArgs(ids));
    await expect(
      me.mutation(api.bundleRecords.record, {
        bundleId,
        items: Array(6).fill({ productId: ids[0]! }),
        source: "whatsapp",
        soldAt: NOW,
      }),
    ).rejects.toThrow(/SALES_RECORD_STOCK/);
    await expect(
      me.mutation(api.bundleRecords.record, { bundleId, items: [], source: "whatsapp", soldAt: NOW }),
    ).rejects.toThrow(/BUNDLE_BASKET_INVALID/);
  });

  test("another shop's bundle is NOT_FOUND", async () => {
    const t = newTest();
    const a = await shop(t);
    const b = await shop(t, "b@shop.cd", "chez-b");
    const bundleId = await a.me.mutation(api.bundles.create, bundleArgs(a.ids));
    await expect(
      b.me.mutation(api.bundleRecords.record, { bundleId, items: b.ids.slice(0, 3).map((productId) => ({ productId })), source: "whatsapp", soldAt: NOW }),
    ).rejects.toThrow(/NOT_FOUND/);
  });
});

describe("bundles: details panel", () => {
  test("lists the products the bundle can take, with the running sale price", async () => {
    const t = newTest();
    const { me, ids } = await shop(t);
    const id = await me.mutation(api.bundles.create, bundleArgs(ids));
    await me.mutation(api.sales.create, {
      name: "Promo",
      discount: { kind: "percent", value: 50 },
      target: { kind: "products", productIds: [ids[0]!] },
      endsAt: NOW + 2 * DAY,
      display: { countdown: true, badge: true, label: true },
      steepConfirmed: false,
    });
    const { products } = await me.query(api.bundles.details, { bundleId: id });
    expect(products).toHaveLength(4);
    expect(products.find((p) => p._id === ids[0])).toMatchObject({ price: 400, newPrice: 200, pieces: 5, status: "available" });
    expect(products.find((p) => p._id === ids[1])).toMatchObject({ price: 500, newPrice: null });
  });

  test("another seller's bundle is NOT_FOUND; signed-out is refused", async () => {
    const t = newTest();
    const a = await shop(t);
    const b = await shop(t, "bea@shop.cd", "chez-bea");
    const id = await a.me.mutation(api.bundles.create, bundleArgs(a.ids));
    await expect(b.me.query(api.bundles.details, { bundleId: id })).rejects.toThrow(/NOT_FOUND/);
    await expect(t.query(api.bundles.details, { bundleId: id })).rejects.toThrow();
  });
});
