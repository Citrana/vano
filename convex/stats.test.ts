import type { FunctionReturnType } from "convex/server";
import { afterEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import { as, insertUser, productArgs, sellerWithShop, newTest } from "./lib/test.utils";

type Summary = FunctionReturnType<typeof api.stats.summary>;
function unlocked(summary: Summary): Extract<Summary, { locked: false }> {
  if (summary.locked) throw new Error("expected unlocked stats");
  return summary;
}

const setup = newTest;

afterEach(() => {
  vi.useRealTimers();
});

async function shopWithProduct() {
  const t = setup();
  const { userId, shopId } = await sellerWithShop(t);
  const productId = await as(t, userId).mutation(api.products.create, await productArgs(t));
  return { t, me: as(t, userId), shopId, productId };
}

describe("stats.record*", () => {
  test("unknown or malformed ids are ignored", async () => {
    const t = setup();
    expect(await t.mutation(api.stats.recordShopView, { shopId: "garbage" })).toBe(false);
    expect(await t.mutation(api.stats.recordProductView, { productId: "garbage" })).toBe(false);
    expect(await t.mutation(api.stats.recordWhatsappClick, { productId: "garbage" })).toBe(false);
    expect(await t.run((ctx) => ctx.db.query("shopDailyStats").collect())).toEqual([]);
  });

  test("counts per day and summarizes today / 7 / 30 days", async () => {
    vi.useFakeTimers();
    const { t, me, shopId, productId } = await shopWithProduct();

    vi.setSystemTime(new Date("2026-11-01T10:00:00Z")); // 16 days ago
    await t.mutation(api.stats.recordShopView, { shopId });
    vi.setSystemTime(new Date("2026-11-14T10:00:00Z")); // 3 days ago
    await t.mutation(api.stats.recordShopView, { shopId });
    await t.mutation(api.stats.recordProductView, { productId });
    vi.setSystemTime(new Date("2026-11-17T09:00:00Z")); // today
    await t.mutation(api.stats.recordShopView, { shopId });
    await t.mutation(api.stats.recordShopView, { shopId });
    await t.mutation(api.stats.recordProductView, { productId });
    await t.mutation(api.stats.recordWhatsappClick, { productId });
    vi.setSystemTime(new Date("2026-09-01T10:00:00Z")); // > 30 days ago
    await t.mutation(api.stats.recordShopView, { shopId });

    const summary = unlocked(await me.query(api.stats.summary, { today: "2026-11-17" }));
    expect(summary.today).toEqual({ shopViews: 2, productViews: 1, whatsappClicks: 1, qrViews: 0 });
    expect(summary.last7).toEqual({ shopViews: 3, productViews: 2, whatsappClicks: 1, qrViews: 0 });
    expect(summary.last30).toEqual({ shopViews: 4, productViews: 2, whatsappClicks: 1, qrViews: 0 });
    expect(summary.products).toEqual([{ productId, views: 2, whatsappClicks: 1 }]);
  });

  test("a QR visit counts as a shop view and as a QR visit; other views don't", async () => {
    const { t, me, shopId } = await shopWithProduct();
    await t.mutation(api.stats.recordShopView, { shopId });
    await t.mutation(api.stats.recordShopView, { shopId, source: "qr" });
    await t.mutation(api.stats.recordShopView, { shopId, source: "qr" });
    const rows = await t.run((ctx) => ctx.db.query("shopDailyStats").collect());
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ shopViews: 3, qrViews: 2 });
    const today = new Date().toISOString().slice(0, 10);
    expect(unlocked(await me.query(api.stats.summary, { today })).today).toMatchObject({ shopViews: 3, qrViews: 2 });
  });

  test("a QR visit to an unknown or suspended shop counts nothing", async () => {
    const { t, shopId } = await shopWithProduct();
    expect(await t.mutation(api.stats.recordShopView, { shopId: "garbage", source: "qr" })).toBe(false);
    await t.run((ctx) => ctx.db.patch("shops", shopId, { status: "suspended" }));
    expect(await t.mutation(api.stats.recordShopView, { shopId, source: "qr" })).toBe(false);
    expect(await t.run((ctx) => ctx.db.query("shopDailyStats").collect())).toEqual([]);
  });

  test("summary is scoped to the caller's shop and needs a shop", async () => {
    const { t, shopId } = await shopWithProduct();
    await t.mutation(api.stats.recordShopView, { shopId });
    const other = await sellerWithShop(t, "b@x.com", { slug: "other-shop" });
    const summary = unlocked(await as(t, other.userId).query(api.stats.summary, { today: "2026-11-17" }));
    expect(summary.last30.shopViews).toBe(0);
    const noShop = as(t, await insertUser(t, "c@x.com"));
    await expect(noShop.query(api.stats.summary, { today: "2026-11-17" })).rejects.toThrow(/NO_SHOP/);
    await expect(t.query(api.stats.summary, { today: "2026-11-17" })).rejects.toThrow(/NOT_AUTHENTICATED/);
  });
});
