import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import { MIX_FIRST_MAX, mixProducts } from "./lib/mixProducts";
import { as, newTest, productArgs, sellerWithShop, settingsArgs } from "./lib/test.utils";

const ids = Array.from({ length: 20 }, (_, i) => i);

describe("mixProducts", () => {
  test("same seed, same order; another seed, another order", () => {
    expect(mixProducts(ids, 7)).toEqual(mixProducts(ids, 7));
    expect(mixProducts(ids, 7)).not.toEqual(mixProducts(ids, 8));
  });

  test("never adds, drops or repeats an item, and leaves the input alone", () => {
    const input = [...ids];
    const mixed = mixProducts(input, 42);
    expect([...mixed].sort((a, b) => a - b)).toEqual(ids);
    expect(input).toEqual(ids);
    expect(mixProducts([], 1)).toEqual([]);
    expect(mixProducts([5], 1)).toEqual([5]);
  });

  test("kept-first items lead in their order, at most MIX_FIRST_MAX", () => {
    const mixed = mixProducts(ids, 3, (n) => [9, 4, 15, 2].includes(n));
    expect(mixed.slice(0, MIX_FIRST_MAX)).toEqual([2, 4, 9]);
    expect([...mixed].sort((a, b) => a - b)).toEqual(ids);
  });
});

describe("shops.update mixProducts", () => {
  test("defaults on, toggles, and logs only a real change", async () => {
    const t = newTest();
    const { userId, shopId } = await sellerWithShop(t);
    const me = as(t, userId);
    await me.mutation(api.shops.update, settingsArgs());
    expect((await t.run((ctx) => ctx.db.get("shops", shopId)))?.mixProducts).toBeUndefined();
    await me.mutation(api.shops.update, { ...settingsArgs(), mixProducts: false });
    await me.mutation(api.shops.update, { ...settingsArgs(), mixProducts: false });
    expect((await t.run((ctx) => ctx.db.get("shops", shopId)))?.mixProducts).toBe(false);
    // Not sent = kept.
    await me.mutation(api.shops.update, settingsArgs());
    expect((await t.run((ctx) => ctx.db.get("shops", shopId)))?.mixProducts).toBe(false);
    await me.mutation(api.shops.update, { ...settingsArgs(), mixProducts: true });
    const kinds = (await t.run((ctx) => ctx.db.query("shopActivity").collect())).map((r) => r.kind);
    expect(kinds.filter((k) => k === "shop.mixOff")).toHaveLength(1);
    expect(kinds.filter((k) => k === "shop.mixOn")).toHaveLength(1);
  });

  test("a signed-out caller is refused", async () => {
    const t = newTest();
    await sellerWithShop(t);
    await expect(t.mutation(api.shops.update, { ...settingsArgs(), mixProducts: false })).rejects.toThrow(/NOT_AUTHENTICATED/);
  });
});

describe("products.setMixFirst", () => {
  async function shopWithProducts(count: number) {
    const t = newTest();
    const { userId } = await sellerWithShop(t, "a@x.com", { slug: "shop-a" });
    const me = as(t, userId);
    for (let i = 0; i < count; i++) await me.mutation(api.products.create, await productArgs(t, { name: `P${i}` }));
    const list = await me.query(api.products.listMine, {});
    return { t, me, list };
  }

  test("keeps up to three first, refuses a fourth, frees a spot", async () => {
    const { me, list } = await shopWithProducts(5);
    for (const p of list.slice(0, 3)) await me.mutation(api.products.setMixFirst, { productId: p._id, first: true });
    await expect(me.mutation(api.products.setMixFirst, { productId: list[3]._id, first: true })).rejects.toThrow(/MIX_FIRST_LIMIT/);
    await me.mutation(api.products.setMixFirst, { productId: list[0]._id, first: false });
    await me.mutation(api.products.setMixFirst, { productId: list[3]._id, first: true });
    expect((await me.query(api.products.listMine, {})).filter((p) => p.mixFirst)).toHaveLength(3);
  });

  test("hidden products don't count and editing keeps the pin", async () => {
    const { t, me, list } = await shopWithProducts(5);
    const [a, b, c, d] = list;
    for (const p of [a, b, c]) await me.mutation(api.products.setMixFirst, { productId: p._id, first: true });
    await me.mutation(api.products.setHiddenBySeller, { productId: a._id, hidden: true });
    await me.mutation(api.products.setMixFirst, { productId: d._id, first: true });
    const full = await me.query(api.products.getMine, { productId: b._id });
    await me.mutation(api.products.update, { productId: b._id, ...(await productArgs(t, { name: full!.name })) });
    expect((await me.query(api.products.listMine, {})).find((p) => p._id === b._id)?.mixFirst).toBe(true);
  });

  test("another shop's product is NOT_FOUND; signed-out is refused", async () => {
    const { t, list } = await shopWithProducts(1);
    const other = await sellerWithShop(t, "b@x.com", { slug: "shop-b" });
    await expect(as(t, other.userId).mutation(api.products.setMixFirst, { productId: list[0]._id, first: true })).rejects.toThrow(/NOT_FOUND/);
    await expect(t.mutation(api.products.setMixFirst, { productId: list[0]._id, first: true })).rejects.toThrow(/NOT_AUTHENTICATED/);
  });

  test("the public page tells the shop mixes and which products stay first", async () => {
    const { t, me, list } = await shopWithProducts(2);
    await me.mutation(api.products.setMixFirst, { productId: list[1]._id, first: true });
    const page = await t.query(api.public.shopBySlug, { slug: "shop-a" });
    if (!page || page.suspended) throw new Error("expected a shop");
    expect(page.shop.mixProducts).toBe(true);
    expect(page.products.filter((p) => p.mixFirst).map((p) => p._id)).toEqual([list[1]._id]);
    expect(JSON.stringify(page)).not.toContain("mixFirstAt");
  });
});
