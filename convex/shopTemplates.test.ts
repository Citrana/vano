import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { presetLook } from "./lib/looks/presets";
import type { StoredLook } from "./lib/looks/validators";
import { as, newTest, productArgs, sellerWithShop, setSubscription, storeFile, type T } from "./lib/test.utils";

/** CLAUDE.md "Shop templates": the template is part of the look; Classic is free, the others need `allTemplates`. */

const SLUG = "chez-amani";

const fileExists = (t: T, id: Id<"_storage">) => t.run(async (ctx) => (await ctx.db.system.get("_storage", id)) !== null);

const metroLook = (slideIds: Id<"_storage">[] = []): StoredLook => ({
  v: 1,
  preset: "classic",
  template: "metro",
  overrides: {
    slides: slideIds.map((imageId, i) => ({ imageId, focusX: 50, focusY: 50, title: `Drop ${i + 1}`, button: { target: { kind: "all" } } })),
    highlights: [{ icon: "truck", title: "Delivery in Goma", text: "Same day" }],
  },
});

const rowOf = (t: T, shopId: Id<"shops">) =>
  t.run((ctx) => ctx.db.query("shopLooks").withIndex("by_shopId", (q) => q.eq("shopId", shopId)).unique());

/** Switching templates on a published shop is reviewed (templateRequests.test.ts); these tests switch directly. */
const reviewOff = (t: T) => t.run((ctx) => ctx.db.insert("platformSettings", { signupEnabled: true, templateApproval: false }));

describe("shop templates", () => {
  test("a new shop uses Classic: nothing stored, nothing to publish", async () => {
    const t = newTest();
    const { userId } = await sellerWithShop(t);
    const slug = SLUG;
    const mine = await as(t, userId).query(api.shopLooks.mine, {});
    expect(mine.editing.template).toBeUndefined();
    expect(mine.templatesEntitled).toBe(true); // trial
    expect(mine.templatesUsable).toBe(true);
    const page = await t.query(api.public.shopBySlug, { slug });
    expect(page && !page.suspended && page.shop.look.template).toBe("classic");
  });

  test("saving Classic explicitly stores no template (old looks stay identical)", async () => {
    const t = newTest();
    const { userId, shopId } = await sellerWithShop(t);
    await as(t, userId).mutation(api.shopLooks.saveDraft, { look: { ...presetLook("blush"), template: "classic" } });
    expect((await rowOf(t, shopId))?.draft).toEqual(presetLook("blush"));
  });

  test("Pro / trial publishes Metro with slides and highlights; visitors see them", async () => {
    const t = newTest();
    const { userId, shopId } = await sellerWithShop(t);
    const slug = SLUG;
    const seller = as(t, userId);
    const photo = await storeFile(t);
    await seller.mutation(api.shopLooks.saveDraft, { look: metroLook([photo]) });
    await seller.mutation(api.shopLooks.publish, {});
    expect((await rowOf(t, shopId))?.published?.template).toBe("metro");

    const page = await t.query(api.public.shopBySlug, { slug });
    if (!page || page.suspended) throw new Error("expected a shop");
    const { look } = page.shop;
    expect(look.template).toBe("metro");
    expect(look.slides).toHaveLength(1);
    expect(look.slides[0].image).toMatch(/^https?:/);
    expect(look.slides[0].title).toBe("Drop 1");
    expect(look.highlights).toEqual([{ icon: "truck", title: "Delivery in Goma", text: "Same day" }]);
    // Metro keeps its own palette and square buttons.
    expect(look.colors.background).toBe("#ffffff");
    expect(look.buttons.shape).toBe("square");
    // Never a storage id in public data.
    expect(JSON.stringify(page)).not.toContain(photo);
  });

  test("Free can't publish Metro (PLAN_FEATURE_LOCKED) but can save the draft", async () => {
    const t = newTest();
    const { userId, shopId } = await sellerWithShop(t);
    await setSubscription(t, shopId, { plan: "free", status: "free" });
    const seller = as(t, userId);
    await seller.mutation(api.shopLooks.saveDraft, { look: { ...presetLook("classic"), template: "metro", overrides: {} } });
    await expect(seller.mutation(api.shopLooks.publish, {})).rejects.toThrow(/PLAN_FEATURE_LOCKED/);
    expect((await rowOf(t, shopId))?.draft?.template).toBe("metro");
  });

  test("a downgrade keeps the published template for visitors and the seller", async () => {
    const t = newTest();
    const { userId, shopId } = await sellerWithShop(t);
    const slug = SLUG;
    const seller = as(t, userId);
    const photo = await storeFile(t);
    await seller.mutation(api.shopLooks.saveDraft, { look: metroLook([photo]) });
    await seller.mutation(api.shopLooks.publish, {});

    await setSubscription(t, shopId, { plan: "free", status: "free" });
    const page = await t.query(api.public.shopBySlug, { slug });
    if (!page || page.suspended) throw new Error("expected a shop");
    expect(page.shop.look.template).toBe("metro");
    expect(page.shop.look.slides).toHaveLength(1);
    expect(page.shop.look.highlights.length).toBeGreaterThan(0);
    const mine = await seller.query(api.shopLooks.mine, {});
    expect(mine.templatesEntitled).toBe(false);
    expect(mine.templatesUsable).toBe(true);
    expect((await rowOf(t, shopId))?.published?.template).toBe("metro");
    expect(await fileExists(t, photo)).toBe(true);

    // Still editable and publishable on Free; another template needs the plan.
    await seller.mutation(api.shopLooks.saveDraft, { look: metroLook([photo]) });
    await seller.mutation(api.shopLooks.publish, {});
    // A different template is a reviewed switch: refused without the plan, and a publish keeps the live one.
    await expect(seller.mutation(api.templateRequests.submit, { template: "aura" })).rejects.toThrow(/PLAN_FEATURE_LOCKED/);
    await seller.mutation(api.shopLooks.saveDraft, { look: { ...metroLook([photo]), template: "aura" } });
    await seller.mutation(api.shopLooks.publish, {});
    expect((await rowOf(t, shopId))?.published?.template).toBe("metro");
  });

  test("switching back to Classic keeps the slides (and their photos) for later", async () => {
    const t = newTest();
    await reviewOff(t);
    const { userId, shopId } = await sellerWithShop(t);
    const slug = SLUG;
    const seller = as(t, userId);
    const photo = await storeFile(t);
    await seller.mutation(api.shopLooks.saveDraft, { look: metroLook([photo]) });
    await seller.mutation(api.shopLooks.publish, {});
    const classic: StoredLook = { ...metroLook([photo]), template: undefined };
    await seller.mutation(api.shopLooks.saveDraft, { look: classic });
    await seller.mutation(api.shopLooks.publish, {});

    const row = await rowOf(t, shopId);
    expect(row?.published?.template).toBeUndefined();
    expect(row?.published?.overrides.slides).toHaveLength(1);
    expect(await fileExists(t, photo)).toBe(true);
    const page = await t.query(api.public.shopBySlug, { slug });
    if (!page || page.suspended) throw new Error("expected a shop");
    expect(page.shop.look.template).toBe("classic");
    expect(page.shop.look.slides).toEqual([]);
  });

  test("a removed slide's photo is deleted once nothing uses it", async () => {
    const t = newTest();
    const { userId } = await sellerWithShop(t);
    const seller = as(t, userId);
    const a = await storeFile(t);
    const b = await storeFile(t);
    await seller.mutation(api.shopLooks.saveDraft, { look: metroLook([a, b]) });
    await seller.mutation(api.shopLooks.publish, {});
    await seller.mutation(api.shopLooks.saveDraft, { look: metroLook([a]) });
    expect(await fileExists(t, b)).toBe(true); // still published
    await seller.mutation(api.shopLooks.publish, {});
    expect(await fileExists(t, b)).toBe(false);
    expect(await fileExists(t, a)).toBe(true);
  });

  test("another shop's photo can't be used in a slide", async () => {
    const t = newTest();
    const owner = await sellerWithShop(t);
    const other = await sellerWithShop(t, "b@example.com", { slug: "autre-shop", whatsappNumber: "+243 812 345 679" });
    const photo = await storeFile(t);
    await as(t, owner.userId).mutation(api.shopLooks.saveDraft, { look: metroLook([photo]) });
    await expect(as(t, other.userId).mutation(api.shopLooks.saveDraft, { look: metroLook([photo]) })).rejects.toThrow();
  });

  test("bad slide or highlight values are refused (LOOK_INVALID)", async () => {
    const t = newTest();
    const { userId } = await sellerWithShop(t);
    const seller = as(t, userId);
    const photos = await Promise.all([1, 2, 3, 4].map(() => storeFile(t)));
    await expect(seller.mutation(api.shopLooks.saveDraft, { look: metroLook(photos) })).rejects.toThrow(/LOOK_INVALID/);
    const tooLong: StoredLook = { ...metroLook(), overrides: { highlights: [{ icon: "star", title: "x".repeat(31) }] } };
    await expect(seller.mutation(api.shopLooks.saveDraft, { look: tooLong })).rejects.toThrow(/LOOK_INVALID/);
  });
});

describe("Metro spotlight and offers (public data)", () => {
  const pageOf = async (t: T) => {
    const page = await t.query(api.public.shopBySlug, { slug: SLUG });
    if (!page || page.suspended) throw new Error("expected a shop");
    return page;
  };

  test("the spotlight shows the picked product with its description; hidden or Classic = none", async () => {
    const t = newTest();
    await reviewOff(t);
    const { userId } = await sellerWithShop(t);
    const seller = as(t, userId);
    const productId = await seller.mutation(api.products.create, await productArgs(t, { name: "Robe wax", description: "Pagne cousu main" }));
    await seller.mutation(api.shopLooks.saveDraft, { look: { ...metroLook(), overrides: { spotlight: { productId, title: "  Pick of the week " } } } });
    await seller.mutation(api.shopLooks.publish, {});
    let page = await pageOf(t);
    expect(page.shop.look.spotlight).toEqual({ productId, title: "Pick of the week" });
    expect(page.spotlight).toMatchObject({ _id: productId, name: "Robe wax", description: "Pagne cousu main" });
    expect(page.spotlight?.coverUrl).toMatch(/^https?:/);

    await seller.mutation(api.products.setHiddenBySeller, { productId, hidden: true });
    page = await pageOf(t);
    expect(page.spotlight).toBeNull();

    // Back on Classic: no spotlight (the choice stays saved).
    await seller.mutation(api.shopLooks.saveDraft, { look: { ...presetLook("classic"), overrides: { spotlight: { productId } } } });
    await seller.mutation(api.shopLooks.publish, {});
    expect((await pageOf(t)).shop.look.spotlight).toBeNull();
  });

  test("another shop's product can't be the spotlight (NOT_FOUND)", async () => {
    const t = newTest();
    const owner = await sellerWithShop(t);
    const other = await sellerWithShop(t, "b@example.com", { slug: "autre-shop", whatsappNumber: "+243 812 345 679" });
    const theirs = await as(t, other.userId).mutation(api.products.create, await productArgs(t));
    await expect(
      as(t, owner.userId).mutation(api.shopLooks.saveDraft, { look: { ...metroLook(), overrides: { spotlight: { productId: theirs } } } }),
    ).rejects.toThrow(/NOT_FOUND/);
  });

  test("Free keeps the spotlight; a running sale gives an offer tile with its name and discount (offers need the sales plan)", async () => {
    const t = newTest();
    const { userId, shopId } = await sellerWithShop(t);
    const seller = as(t, userId);
    const productId = await seller.mutation(api.products.create, await productArgs(t, { price: 10_000 }));
    await seller.mutation(api.shopLooks.saveDraft, { look: { ...metroLook(), overrides: { spotlight: { productId } } } });
    await seller.mutation(api.shopLooks.publish, {});
    await seller.mutation(api.sales.create, {
      name: "Black Friday",
      discount: { kind: "percent", value: 30 },
      target: { kind: "shop", excludedIds: [] },
      endsAt: Date.now() + 86_400_000,
      display: { countdown: true, badge: true, label: true },
      steepConfirmed: false,
    });
    const page = await pageOf(t);
    expect(page.offers).toEqual([{ name: "Black Friday", percent: 30, coverUrl: expect.stringMatching(/^https?:/), link: { kind: "sale" } }]);

    await setSubscription(t, shopId, { plan: "free", status: "free" });
    const free = await pageOf(t);
    expect(free.spotlight).not.toBeNull();
    expect(free.offers).toEqual([]);
  });
});

describe("Metro hero: the banner under a live event banner", () => {
  test("a visitor gets both, the covered photo as a URL", async () => {
    const t = newTest();
    const { userId } = await sellerWithShop(t);
    const seller = as(t, userId);
    const photo = await storeFile(t);
    await seller.mutation(api.shopLooks.saveDraft, {
      look: {
        ...metroLook(),
        overrides: {
          banner: { kind: "photo", imageId: photo, focusX: 50, focusY: 50, zoom: 1, height: "md" },
          promo: { design: { template: "sale", palette: "hotPink", font: "bold", headline: "Big sale", stickers: ["percentBurst"] }, height: "md" },
        },
      },
    });
    await seller.mutation(api.shopLooks.publish, {});
    const page = await t.query(api.public.shopBySlug, { slug: SLUG });
    if (!page || page.suspended) throw new Error("expected a shop");
    expect(page.shop.look.banner.kind).toBe("event");
    const covered = page.shop.look.coveredBanner;
    expect(covered?.kind === "photo" && covered.image).toMatch(/^https?:/);
    expect(JSON.stringify(page)).not.toContain(photo);
  });
});

describe("Aura's hero cards", () => {
  const auraLook = (ids: Id<"_storage">[]): StoredLook => {
    const [large, top, bottom] = ids.map((imageId, i) => ({ imageId, title: `Card ${i + 1}`, target: { kind: "all" as const } }));
    return { v: 1, preset: "classic", template: "aura", overrides: { heroCards: { large, top, bottom } } };
  };

  test("publishing needs all three cards; a half-filled draft saves", async () => {
    const t = newTest();
    const { userId, shopId } = await sellerWithShop(t);
    const seller = as(t, userId);
    const photo = await storeFile(t);
    await seller.mutation(api.shopLooks.saveDraft, { look: auraLook([photo]) });
    await expect(seller.mutation(api.shopLooks.publish, {})).rejects.toThrow(/HERO_CARDS_REQUIRED/);
    expect((await rowOf(t, shopId))?.draft?.overrides.heroCards?.large?.imageId).toBe(photo);
  });

  test("published cards reach visitors as URLs; a replaced photo is deleted", async () => {
    const t = newTest();
    const { userId } = await sellerWithShop(t);
    const seller = as(t, userId);
    const [a, b, c, d] = [await storeFile(t), await storeFile(t), await storeFile(t), await storeFile(t)];
    await seller.mutation(api.shopLooks.saveDraft, { look: auraLook([a, b, c]) });
    await seller.mutation(api.shopLooks.publish, {});
    const page = await t.query(api.public.shopBySlug, { slug: SLUG });
    if (!page || page.suspended) throw new Error("expected a shop");
    expect(page.shop.look.template).toBe("aura");
    expect(page.shop.look.heroCards).toHaveLength(3);
    expect(page.shop.look.heroCards[0].image).toMatch(/^https?:/);
    expect(JSON.stringify(page)).not.toContain(a);

    await seller.mutation(api.shopLooks.saveDraft, { look: auraLook([d, b, c]) });
    await seller.mutation(api.shopLooks.publish, {});
    expect(await fileExists(t, a)).toBe(false);
    expect(await fileExists(t, d)).toBe(true);
  });

  test("another shop's photo can't be put on a card", async () => {
    const t = newTest();
    const first = await sellerWithShop(t);
    const other = await sellerWithShop(t, "other@example.com", { slug: "other-shop" });
    const photo = await storeFile(t);
    await as(t, first.userId).mutation(api.shopLooks.saveDraft, { look: auraLook([photo]) });
    await expect(as(t, other.userId).mutation(api.shopLooks.saveDraft, { look: auraLook([photo]) })).rejects.toThrow();
  });
});
