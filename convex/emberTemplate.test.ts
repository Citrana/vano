import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { cleanPromoBanners, PROMO_BANNER_SLOTS, PROMO_BANNER_TITLE_MAX } from "./lib/looks/promoBanners";
import type { StoredLook } from "./lib/looks/validators";
import {
  as,
  builtInRoles,
  insertUserWithRole,
  newTest,
  productArgs,
  sellerWithShop,
  setSubscription,
  storeFile,
  type T,
} from "./lib/test.utils";

/** CLAUDE.md "Shop templates": Ember, its promo banners and its card summaries. */

const SLUG = "chez-amani";

const fileExists = (t: T, id: Id<"_storage">) => t.run(async (ctx) => (await ctx.db.system.get("_storage", id)) !== null);

const banner = (imageId: Id<"_storage">, title?: string) => ({
  imageId,
  focusX: 50,
  focusY: 50,
  target: { kind: "all" as const },
  ...(title === undefined ? {} : { title }),
});

const emberLook = (square?: Id<"_storage">, wide?: Id<"_storage">): StoredLook => ({
  v: 1,
  preset: "classic",
  template: "ember",
  overrides: {
    promoBanners: {
      ...(square ? { square: banner(square, "  New  season ") } : {}),
      ...(wide ? { wide: banner(wide) } : {}),
    },
  },
});

async function publicPage(t: T) {
  const page = await t.query(api.public.shopBySlug, { slug: SLUG });
  if (!page || page.suspended) throw new Error("expected a shop");
  return page;
}

describe("promo banner rules", () => {
  const id = "a" as Id<"_storage">;
  const other = "b" as Id<"_storage">;

  test("trims titles and drops empty ones", () => {
    expect(cleanPromoBanners({ square: banner(id, "  Hello   there "), wide: banner(other, "   ") })).toEqual({
      square: banner(id, "Hello there"),
      wide: banner(other),
    });
  });

  test("a tile may set only a title or a link; an empty one is dropped; other cards need a photo and a link", () => {
    const empty = { focusX: 50, focusY: 50 };
    const shoes = { kind: "category" as const, category: "shoes" as const };
    expect(cleanPromoBanners({ tile1: { ...empty, title: " Heels " }, tile2: { ...empty, target: shoes }, tile3: empty })).toEqual({
      tile1: { ...empty, title: "Heels" },
      tile2: { ...empty, target: shoes },
    });
    for (const slot of ["square", "wide", "card1", "card2"] as const) {
      expect(cleanPromoBanners({ [slot]: { ...empty, target: shoes } })).toBeNull();
      expect(cleanPromoBanners({ [slot]: { ...empty, imageId: id } })).toBeNull();
    }
  });

  test("every card may open the same category", () => {
    const target = { kind: "category" as const, category: "clothes" as const };
    const banners = Object.fromEntries(PROMO_BANNER_SLOTS.map((slot) => [slot, { ...banner(slot as Id<"_storage">), target }]));
    expect(Object.keys(cleanPromoBanners(banners) ?? {})).toHaveLength(PROMO_BANNER_SLOTS.length);
  });

  test("refuses a long title, a focus point outside the photo and the same photo twice", () => {
    expect(cleanPromoBanners({ square: banner(id, "x".repeat(PROMO_BANNER_TITLE_MAX + 1)) })).toBeNull();
    expect(cleanPromoBanners({ square: { ...banner(id), focusX: 101 } })).toBeNull();
    expect(cleanPromoBanners({ square: banner(id), wide: banner(id) })).toBeNull();
  });
});

describe("Ember", () => {
  test("publishes its banners as URLs, with card summaries; Classic carries neither", async () => {
    const t = newTest();
    const { userId } = await sellerWithShop(t);
    const seller = as(t, userId);
    await seller.mutation(api.products.create, await productArgs(t, { description: "Robe en pagne cousue main" }));
    expect((await publicPage(t)).products[0].summary).toBeNull();

    const [square, wide] = [await storeFile(t), await storeFile(t)];
    await seller.mutation(api.shopLooks.saveDraft, { look: emberLook(square, wide) });
    await seller.mutation(api.shopLooks.publish, {});

    const page = await publicPage(t);
    expect(page.shop.look.template).toBe("ember");
    expect(page.shop.look.promoBanners.map((b) => [b.slot, b.title])).toEqual([
      ["square", "New season"],
      ["wide", null],
    ]);
    expect(page.shop.look.promoBanners[0].image).toMatch(/^https?:/);
    expect(page.products[0].summary).toBe("Robe en pagne cousue main");
    expect(JSON.stringify(page)).not.toContain(square);
    expect(JSON.stringify(page)).not.toContain(userId);
  });

  test("a removed banner's photo is deleted; another shop can't use a photo", async () => {
    const t = newTest();
    const { userId } = await sellerWithShop(t);
    const seller = as(t, userId);
    const [square, wide] = [await storeFile(t), await storeFile(t)];
    await seller.mutation(api.shopLooks.saveDraft, { look: emberLook(square, wide) });

    const other = await sellerWithShop(t, "other@shop.cd", { slug: "autre-boutique" });
    await expect(as(t, other.userId).mutation(api.shopLooks.saveDraft, { look: emberLook(square) })).rejects.toThrow();

    await seller.mutation(api.shopLooks.saveDraft, { look: emberLook(square) });
    expect(await fileExists(t, square)).toBe(true);
    expect(await fileExists(t, wide)).toBe(false);
  });

  test("tiles and small cards publish, photos are claimed and deleted, and a tile needs no photo", async () => {
    const t = newTest();
    const { userId } = await sellerWithShop(t);
    const seller = as(t, userId);
    const [tilePhoto, cardPhoto] = [await storeFile(t), await storeFile(t)];
    const target = { kind: "category" as const, category: "clothes" as const };
    const look: StoredLook = {
      ...emberLook(),
      overrides: {
        promoBanners: {
          tile1: { ...banner(tilePhoto, "Dresses"), target },
          tile2: { focusX: 50, focusY: 50, target },
          card1: { ...banner(cardPhoto), target },
        },
      },
    };
    await seller.mutation(api.shopLooks.saveDraft, { look });
    await seller.mutation(api.shopLooks.publish, {});

    const page = await publicPage(t);
    expect(page.shop.look.promoBanners.map((b) => [b.slot, b.image === null, b.title])).toEqual([
      ["tile1", false, "Dresses"],
      ["tile2", true, null],
      ["card1", false, null],
    ]);
    expect(JSON.stringify(page)).not.toContain(cardPhoto);

    await seller.mutation(api.shopLooks.saveDraft, { look: emberLook() });
    await seller.mutation(api.shopLooks.publish, {});
    expect(await fileExists(t, tilePhoto)).toBe(false);
    expect(await fileExists(t, cardPhoto)).toBe(false);
  });

  test("a downgrade keeps its banners and summaries; Free can re-publish it but not switch to another", async () => {
    const t = newTest();
    const { userId, shopId } = await sellerWithShop(t);
    const seller = as(t, userId);
    await seller.mutation(api.products.create, await productArgs(t));
    await seller.mutation(api.shopLooks.saveDraft, { look: emberLook(await storeFile(t)) });
    await seller.mutation(api.shopLooks.publish, {});
    await setSubscription(t, shopId, { plan: "free", status: "free" });

    const page = await publicPage(t);
    expect(page.shop.look.template).toBe("ember");
    expect(page.shop.look.promoBanners.length).toBeGreaterThan(0);
    expect(page.products[0].summary).not.toBeNull();
    await seller.mutation(api.shopLooks.saveDraft, { look: emberLook(await storeFile(t)) });
    await seller.mutation(api.shopLooks.publish, {});
    await expect(seller.mutation(api.templateRequests.submit, { template: "metro" })).rejects.toThrow(/PLAN_FEATURE_LOCKED/);
  });

  test("an admin's banner reset removes the promo banners", async () => {
    const t = newTest();
    const roles = await builtInRoles(t);
    const admin = await insertUserWithRole(t, "boss@vano.app", roles.super_admin);
    const { userId, shopId } = await sellerWithShop(t, "amani@shop.cd");
    const seller = as(t, userId);
    await seller.mutation(api.shopLooks.saveDraft, { look: emberLook(await storeFile(t)) });
    await seller.mutation(api.shopLooks.publish, {});

    await as(t, admin).mutation(api.admin.shopLooks.reset, { shopId, scope: "banner", reason: "Misleading banner" });
    const page = await publicPage(t);
    expect(page.shop.look.template).toBe("ember");
    expect(page.shop.look.promoBanners).toEqual([]);
  });
});
