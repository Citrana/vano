import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { findRoleByKey } from "./lib/roles";
import {
  as,
  builtInRoles,
  insertUserWithRole,
  newTest,
  productArgs,
  sellerWithShop,
  settingsArgs,
  storeFile,
  type T,
} from "./lib/test.utils";

/**
 * Data written before the RBAC work has no role / status / hidden fields
 * and was never counted. Tests insert such "legacy" documents directly.
 */

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

async function migrate(t: T) {
  const result = await t.mutation(internal.migrations.rbacV1, {});
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  return result;
}

const status = (t: T) => t.query(internal.migrations.rbacV1Status, {});

async function legacyUser(t: T, email: string): Promise<Id<"users">> {
  return await t.run((ctx) => ctx.db.insert("users", { email }));
}

async function legacyShop(t: T, ownerId: Id<"users">, slug: string): Promise<Id<"shops">> {
  return await t.run((ctx) =>
    ctx.db.insert("shops", {
      ownerId,
      name: "Old shop",
      slug,
      currency: "USD",
      language: "fr",
      categories: ["clothes", "shoes"],
      whatsappNumber: "+243812345678",
      city: "Goma",
      country: "CD",
    }),
  );
}

async function legacyProduct(t: T, shopId: Id<"shops">): Promise<Id<"products">> {
  const imageId = await storeFile(t);
  return await t.run((ctx) =>
    ctx.db.insert("products", {
      shopId,
      name: "Robe",
      price: 2500,
      category: "clothes",
      sizes: [],
      colors: [],
      imageIds: [imageId],
      soldOut: false,
      updatedAt: 0,
    }),
  );
}

describe("migrations:rbacV1", () => {
  test("fixes legacy documents and backfills the counters", async () => {
    const t = newTest();
    const userId = await legacyUser(t, "old@example.com");
    const shopId = await legacyShop(t, userId, "old-shop");
    const productId = await legacyProduct(t, shopId);
    await t.run((ctx) =>
      ctx.db.insert("shopDailyStats", {
        shopId,
        day: "2026-01-01",
        shopViews: 4,
        productViews: 2,
        whatsappClicks: 3,
      }),
    );
    expect((await status(t)).totals).toEqual({ users: 0, shops: 0, products: 0, whatsappClicks: 0 });

    expect(await migrate(t)).toBe("started");

    const seller = await t.run(async (ctx) => (await findRoleByKey(ctx, "seller"))!._id);
    expect(await t.run((ctx) => ctx.db.get("users", userId))).toMatchObject({
      roleId: seller,
      status: "active",
    });
    expect((await t.run((ctx) => ctx.db.get("shops", shopId)))?.status).toBe("active");
    expect((await t.run((ctx) => ctx.db.get("products", productId)))?.hidden).toBe(false);
    expect(await status(t)).toMatchObject({
      status: "done",
      totals: { users: 1, shops: 1, products: 1, whatsappClicks: 3 },
    });
  });

  test("never overwrites an existing role or status", async () => {
    const t = newTest();
    const ids = await builtInRoles(t);
    const admin = await insertUserWithRole(t, "boss@example.com", ids.super_admin);
    const suspended = await t.run((ctx) =>
      ctx.db.insert("users", { email: "s@example.com", status: "suspended" }),
    );
    await migrate(t);
    expect((await t.run((ctx) => ctx.db.get("users", admin)))?.roleId).toBe(ids.super_admin);
    expect(await t.run((ctx) => ctx.db.get("users", suspended))).toMatchObject({
      roleId: ids.seller,
      status: "suspended",
    });
  });

  test("doesn't double count what was already counted live", async () => {
    const t = newTest();
    // Counted live (created through the app after the counters shipped)…
    const { userId } = await sellerWithShop(t, "new@example.com", { slug: "new-shop" });
    await as(t, userId).mutation(api.products.create, {
      name: "Robe",
      price: 2500,
      category: "clothes",
      sizes: [],
      colors: [],
      imageIds: [await storeFile(t)],
      soldOut: false,
      pieces: 3,
      costPrice: 1000,
    });
    // …plus legacy data that wasn't.
    const old = await legacyUser(t, "old@example.com");
    await legacyShop(t, old, "old-shop");
    await migrate(t);
    // The app-created user was inserted directly by the test helper, so it
    // is counted by the backfill only; shops/products must not be doubled.
    expect((await status(t)).totals).toEqual({ users: 2, shops: 2, products: 1, whatsappClicks: 0 });
  });

  test("works across many batches", async () => {
    const t = newTest();
    await t.run(async (ctx) => {
      for (let i = 0; i < 250; i++) await ctx.db.insert("users", { email: `u${i}@example.com` });
    });
    await migrate(t);
    const missing = await t.run(async (ctx) =>
      (await ctx.db.query("users").collect()).filter((u) => !u.roleId || !u.status),
    );
    expect(missing).toHaveLength(0);
    expect((await status(t)).totals.users).toBe(250);
  });

  test("runs once: a second run changes nothing", async () => {
    const t = newTest();
    await legacyUser(t, "old@example.com");
    expect((await status(t)).status).toBe("not_started");
    expect(await t.mutation(internal.migrations.rbacV1, {})).toBe("started");
    expect(await t.mutation(internal.migrations.rbacV1, {})).toBe("already_running");
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await migrate(t)).toBe("already_done");
    expect((await status(t)).totals.users).toBe(1);
  });

  test("an existing seller can still edit their shop afterwards", async () => {
    const t = newTest();
    const userId = await legacyUser(t, "old@example.com");
    await legacyShop(t, userId, "old-shop");
    await migrate(t);
    await as(t, userId).mutation(api.shops.update, settingsArgs({ city: "Kinshasa" }));
    expect((await as(t, userId).query(api.shops.myShop, {}))?.city).toBe("Kinshasa");
  });
});

describe("migrations:looksV1", () => {
  test("moves shops.theme to a published look and clears it; existing looks win", async () => {
    const t = newTest();
    const soft = await sellerWithShop(t, "a@x.com", { slug: "shop-a" });
    const dark = await sellerWithShop(t, "b@x.com", { slug: "shop-b" });
    const none = await sellerWithShop(t, "c@x.com", { slug: "shop-c" });
    await t.run(async (ctx) => {
      await ctx.db.patch("shops", soft.shopId, { theme: "soft" });
      await ctx.db.patch("shops", dark.shopId, { theme: "dark" });
    });
    // shop-b already designed a look: it's kept.
    await as(t, dark.userId).mutation(api.shopLooks.saveDraft, {
      look: { v: 1, preset: "ocean", overrides: {} },
    });
    await as(t, dark.userId).mutation(api.shopLooks.publish, {});

    expect(await t.mutation(internal.migrations.looksV1, {})).toBe("started");
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await t.query(internal.migrations.looksV1Status, {})).toMatchObject({ status: "done" });
    expect(await t.mutation(internal.migrations.looksV1, {})).toBe("already_done");

    const lookOf = async (userId: Id<"users">) => (await as(t, userId).query(api.shopLooks.mine, {})).published;
    expect((await lookOf(soft.userId))?.preset).toBe("blush");
    expect((await lookOf(dark.userId))?.preset).toBe("ocean");
    expect(await lookOf(none.userId)).toBeNull();
    for (const { shopId } of [soft, dark, none]) {
      expect((await t.run((ctx) => ctx.db.get("shops", shopId)))?.theme).toBeUndefined();
    }
    expect((await as(t, soft.userId).query(api.shops.myShop, {}))?.hasLook).toBe(true);
    expect((await as(t, none.userId).query(api.shops.myShop, {}))?.hasLook).toBe(false);
  });
});

describe("migrations:plansV1", () => {
  test("stores the seed once; an existing config is never overwritten; safe to repeat", async () => {
    const t = newTest();
    expect(await t.query(internal.migrations.plansV1Status, {})).toMatchObject({ status: "not_started" });
    expect(await t.mutation(internal.migrations.plansV1, {})).toBe("seeded");
    expect(await t.mutation(internal.migrations.plansV1, {})).toBe("already_done");
    const rows = await t.run((ctx) => ctx.db.query("planConfig").collect());
    expect(rows).toHaveLength(1);
    expect(rows[0].version).toBe(1);
    expect(await t.query(internal.migrations.plansV1Status, {})).toMatchObject({ status: "done" });

    // A deployment where an admin already saved a config before the migration ran.
    const t2 = newTest();
    const { plans, features, updatedAt } = rows[0];
    await t2.run((ctx) => ctx.db.insert("planConfig", { version: 7, updatedAt, plans, features }));
    expect(await t2.mutation(internal.migrations.plansV1, {})).toBe("already_configured");
    expect((await t2.run((ctx) => ctx.db.query("planConfig").collect()))[0].version).toBe(7);
  });
});

describe("migrations:brandRenameV1", () => {
  test("renames the old name in the stored plan texts once, bumping the version; safe to repeat", async () => {
    const t = newTest();
    await t.mutation(internal.migrations.plansV1, {});
    await t.run(async (ctx) => {
      const doc = (await ctx.db.query("planConfig").first())!;
      const features = structuredClone(doc.features);
      features.shopLink.pricing.label = { en: "Your Vano link", fr: "Votre lien Vano" };
      await ctx.db.patch("planConfig", doc._id, { features });
    });
    expect(await t.mutation(internal.migrations.brandRenameV1, {})).toBe("renamed");
    const doc = (await t.run((ctx) => ctx.db.query("planConfig").first()))!;
    expect(doc.features.shopLink.pricing.label).toEqual({ en: "Your Shopvano link", fr: "Votre lien Shopvano" });
    expect(doc.version).toBe(2);
    expect(await t.mutation(internal.migrations.brandRenameV1, {})).toBe("already_done");
    expect(await t.query(internal.migrations.brandRenameV1Status, {})).toMatchObject({ status: "done" });
  });

  test("a config already on the new name, or no config at all, is left alone", async () => {
    const t = newTest();
    await t.mutation(internal.migrations.plansV1, {});
    expect(await t.mutation(internal.migrations.brandRenameV1, {})).toBe("nothing_to_rename");
    expect((await t.run((ctx) => ctx.db.query("planConfig").first()))!.version).toBe(1);
    const fresh = newTest();
    expect(await fresh.mutation(internal.migrations.brandRenameV1, {})).toBe("nothing_to_rename");
    expect(await fresh.run((ctx) => ctx.db.query("planConfig").collect())).toHaveLength(0);
  });
});

describe("migrations:trialProOnlyV1", () => {
  test("notes trial shops with Business features once; plans and exceptions are untouched", async () => {
    const t = newTest();
    const withException = await sellerWithShop(t, "a@x.com", { slug: "shop-a" });
    const plain = await sellerWithShop(t, "b@x.com", { slug: "shop-b" });
    const admin = await insertUserWithRole(t, "admin@x.com", (await builtInRoles(t)).super_admin);
    const ends = Date.now() + 10 * 86_400_000;
    await t.run((ctx) =>
      ctx.db.insert("planExceptions", {
        shopId: withException.shopId,
        feature: "discountCodes",
        value: true,
        endsAt: ends,
        reason: "Partner",
        createdBy: admin,
        active: true,
      }),
    );
    const before = await t.run((ctx) => ctx.db.query("subscriptions").collect());

    expect(await t.mutation(internal.migrations.trialProOnlyV1, {})).toBe("started");
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await t.query(internal.migrations.trialProOnlyV1Status, {})).toMatchObject({ status: "done" });
    expect(await t.mutation(internal.migrations.trialProOnlyV1, {})).toBe("already_done");

    const notes = await t.run((ctx) => ctx.db.query("notifications").collect());
    expect(notes.map((n) => [n.userId, n.data.type])).toEqual([[withException.userId, "plan.trialProOnly"]]);
    expect(notes.some((n) => n.userId === plain.userId)).toBe(false);
    expect(await t.run((ctx) => ctx.db.query("subscriptions").collect())).toEqual(before);
    expect(await t.run((ctx) => ctx.db.query("planExceptions").collect())).toMatchObject([{ active: true, feature: "discountCodes" }]);
  });
});

describe("emailVerifiedV1", () => {
  async function insertAccount(t: T, email: string, extra: { emailVerified?: string; provider?: string } = {}) {
    return await t.run(async (ctx) => {
      const userId = await ctx.db.insert("users", { email });
      const accountId = await ctx.db.insert("authAccounts", {
        userId,
        provider: extra.provider ?? "password",
        providerAccountId: email,
        ...(extra.emailVerified ? { emailVerified: extra.emailVerified } : {}),
      });
      return { userId, accountId };
    });
  }

  async function run(t: T, before: number) {
    const result = await t.mutation(internal.migrations.emailVerifiedV1, { before });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    return result;
  }

  test("accounts created before the cutoff count as verified; newer ones still need their code", async () => {
    const t = newTest();
    const old = await insertAccount(t, "old@example.com");
    const other = await insertAccount(t, "oauth@example.com", { provider: "github" });
    vi.advanceTimersByTime(1000);
    const cutoff = Date.now();
    vi.advanceTimersByTime(1000);
    const fresh = await insertAccount(t, "new@example.com");

    expect(await run(t, cutoff)).toBe("started");
    const read = (id: Id<"authAccounts">) => t.run((ctx) => ctx.db.get("authAccounts", id));
    const user = (id: Id<"users">) => t.run((ctx) => ctx.db.get("users", id));
    expect((await read(old.accountId))!.emailVerified).toBe("old@example.com");
    expect((await user(old.userId))!.emailVerificationTime).toBe(cutoff);
    expect((await read(other.accountId))!.emailVerified).toBeUndefined();
    expect((await read(fresh.accountId))!.emailVerified).toBeUndefined();
    expect((await user(fresh.userId))!.emailVerificationTime).toBeUndefined();
    expect(await t.query(internal.migrations.emailVerifiedV1Status, {})).toMatchObject({ status: "done" });
  });

  test("idempotent and never overwrites a verification", async () => {
    const t = newTest();
    const done = await insertAccount(t, "done@example.com", { emailVerified: "done@example.com" });
    await t.run((ctx) => ctx.db.patch("users", done.userId, { emailVerificationTime: 42 }));
    vi.advanceTimersByTime(1000);
    const cutoff = Date.now();
    await run(t, cutoff);
    expect(await run(t, cutoff)).toBe("already_done");
    const u = await t.run((ctx) => ctx.db.get("users", done.userId));
    expect(u!.emailVerificationTime).toBe(42);
  });

  test("refuses a cutoff in the future", async () => {
    const t = newTest();
    await expect(t.mutation(internal.migrations.emailVerifiedV1, { before: Date.now() + 60_000 })).rejects.toThrow();
    expect(await t.query(internal.migrations.emailVerifiedV1Status, {})).toMatchObject({ status: "not_started" });
  });
});

describe("productColorsV1", () => {
  async function run(t: T) {
    const result = await t.mutation(internal.migrations.productColorsV1, {});
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    return result;
  }

  test("old words become keys, duplicates collapse, keys stay, counts are reported", async () => {
    const t = newTest();
    const { userId } = await sellerWithShop(t);
    const seller = as(t, userId);
    const make = async (code: string) =>
      seller.mutation(api.products.create, { ...(await productArgs(t)), code });
    const a = await make("A1");
    const b = await make("B1");
    const c = await make("C1");
    const d = await make("D1");
    const set = (id: Id<"products">, colors: string[]) => t.run((ctx) => ctx.db.patch("products", id, { colors }));
    await set(a, ["Rouge", "red", "Noir"]);
    await set(b, ["Maroon", "Zorglub"]);
    await set(c, ["black", "red"]);
    await set(d, []);

    expect(await run(t)).toBe("started");
    const read = async (id: Id<"products">) => (await t.run((ctx) => ctx.db.get("products", id)))!.colors;
    expect(await read(a)).toEqual(["black", "red"]);
    expect(await read(b)).toEqual(["burgundy", "multicolor"]);
    expect(await read(c)).toEqual(["black", "red"]);
    expect(await read(d)).toEqual([]);
    const status = await t.query(internal.migrations.productColorsV1Status, {});
    expect(status).toMatchObject({ status: "done", counts: { changed: 2, exact: 3, fallback: 1, products: 4 } });
  });

  test("idempotent", async () => {
    const t = newTest();
    expect(await run(t)).toBe("started");
    expect(await run(t)).toBe("already_done");
  });
});

describe("migrations:categoriesV1Status", () => {
  test("counts products, finds none with an unknown category, and old shop category lists", async () => {
    const t = newTest();
    const { userId, shopId } = await sellerWithShop(t);
    await as(t, userId).mutation(api.products.create, await productArgs(t, { category: "clothes" }));
    await t.run((ctx) => ctx.db.patch("shops", shopId, { categories: ["clothes", "shoes"] }));
    expect(await t.query(internal.migrations.categoriesV1Status, {})).toEqual({
      products: 1,
      unknownProducts: 0,
      shopsWithLegacyCategories: 1,
    });
  });
});

describe("migrations:salesAllPlansV1", () => {
  test("an old Business-only config gets sales on every plan; runs once", async () => {
    const t = newTest();
    await t.mutation(internal.migrations.plansV1, {});
    // The config as stored before: stock management Business-only, no sales keys.
    await t.run(async (ctx) => {
      const doc = (await ctx.db.query("planConfig").first())!;
      const features = { ...doc.features } as Record<string, unknown>;
      for (const key of ["salesHistoryMonths", "salesInsights", "salesAttribution", "salesRefunds", "lowStockAlerts"]) delete features[key];
      const stock = doc.features.stockManagement;
      features.stockManagement = { ...stock, values: { free: false, pro: false, business: true, enterprise: true } };
      await ctx.db.replace("planConfig", doc._id, { ...doc, features: features as typeof doc.features });
    });
    expect(await t.query(internal.migrations.salesAllPlansV1Status, {})).toMatchObject({ status: "not_started" });
    expect(await t.mutation(internal.migrations.salesAllPlansV1, {})).toBe("updated");
    const doc = (await t.run((ctx) => ctx.db.query("planConfig").first()))!;
    expect(doc.features.stockManagement.values.free).toBe(true);
    expect(doc.features.salesHistoryMonths.values).toEqual({ free: 2, pro: null, business: null, enterprise: null });
    expect(doc.features.salesRefunds.values.business).toBe(true);
    expect(doc.features.salesInsights.values).toMatchObject({ free: false, pro: true });
    expect(await t.mutation(internal.migrations.salesAllPlansV1, {})).toBe("already_done");
    expect(await t.query(internal.migrations.salesAllPlansV1Status, {})).toMatchObject({ status: "done" });
  });
  test("without a stored config there is nothing to change", async () => {
    const t = newTest();
    expect(await t.mutation(internal.migrations.salesAllPlansV1, {})).toBe("no_config");
  });
});

describe("migrations:analyticsPlansV1", () => {
  test("a stored config gets offerResults, the reworded rows and drops advancedStats; runs once", async () => {
    const t = newTest();
    await t.mutation(internal.migrations.plansV1, {});
    // The config as stored before: an advancedStats row, old texts, no offerResults.
    await t.run(async (ctx) => {
      const doc = (await ctx.db.query("planConfig").first())!;
      const features = { ...doc.features } as Record<string, unknown>;
      delete features.offerResults;
      features.advancedStats = doc.features.salesAttribution;
      features.shopStats = { ...doc.features.shopStats, pricing: { ...doc.features.shopStats.pricing, en: "Shop stats (views, WhatsApp clicks, best-viewed products)" } };
      await ctx.db.replace("planConfig", doc._id, { ...doc, features: features as typeof doc.features });
    });
    expect(await t.query(internal.migrations.analyticsPlansV1Status, {})).toMatchObject({ status: "not_started" });
    expect(await t.mutation(internal.migrations.analyticsPlansV1, {})).toBe("updated");
    const doc = (await t.run((ctx) => ctx.db.query("planConfig").first()))!;
    expect(doc.features.offerResults.values).toEqual({ free: false, pro: false, business: true, enterprise: true });
    expect(JSON.stringify(doc.features.shopStats.pricing)).toContain("Shop views and WhatsApp taps in Analytics");
    expect("advancedStats" in doc.features).toBe(false);
    expect(await t.mutation(internal.migrations.analyticsPlansV1, {})).toBe("already_done");
    expect(await t.query(internal.migrations.analyticsPlansV1Status, {})).toMatchObject({ status: "done" });
  });
  test("without a stored config there is nothing to change", async () => {
    const t = newTest();
    expect(await t.mutation(internal.migrations.analyticsPlansV1, {})).toBe("no_config");
  });
});
