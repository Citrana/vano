import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { signupAllowed } from "./lib/accounts";
import { CLAIM_TTL_MS, OFFER_TTL_MS, SUPPORT_GRANT_MS } from "./lib/assisted";
import {
  as,
  builtInRoles,
  insertRole,
  insertUser,
  insertUserWithRole,
  newTest,
  productArgs,
  sellerWithShop,
  setSubscription,
  shopArgs,
  type T,
} from "./lib/test.utils";

const DAY = 86_400_000;

beforeEach(() => {
  vi.stubEnv("SITE_URL", "http://localhost:3000");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

async function setup() {
  const t = newTest();
  const ids = await builtInRoles(t);
  const admin = await insertUserWithRole(t, "boss@vano.app", ids.super_admin);
  return { t, ids, admin, boss: as(t, admin) };
}

function assistedArgs(overrides: Record<string, unknown> = {}) {
  return { ...shopArgs({ name: "Chez Zawadi", slug: "chez-zawadi" }), ownerEmail: "zawadi@example.com", ownerName: "Zawadi", ...overrides };
}

async function unclaimedShop(t: T, boss: ReturnType<typeof as>, overrides: Record<string, unknown> = {}) {
  return await boss.mutation(api.admin.assistedShops.create, assistedArgs(overrides));
}

const types = async (t: T, userId: Id<"users">) =>
  (await as(t, userId).query(api.notifications.inbox.latest, {})).map((n) => n.data.type);

describe("preview and create: who may, and what is checked first", () => {
  test("a new email: preview says new, create makes a placeholder owner, a claim link and an unclaimed shop", async () => {
    const { t, boss, admin } = await setup();
    expect(await boss.query(api.admin.assistedShops.preview, assistedArgs())).toEqual({ ok: true, mode: "new" });
    const { shopId, mode, token, emailSent } = await unclaimedShop(t, boss);
    expect(mode).toBe("new");
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    expect(emailSent).toBe(true);

    const { shop, owner, claim, sub } = await t.run(async (ctx) => {
      const shop = (await ctx.db.get("shops", shopId))!;
      return {
        shop,
        owner: (await ctx.db.get("users", shop.ownerId))!,
        claim: await ctx.db.query("shopClaims").first(),
        sub: await ctx.db.query("subscriptions").withIndex("by_shopId", (q) => q.eq("shopId", shopId)).unique(),
      };
    });
    expect(shop).toMatchObject({ assistedState: "unclaimed", assistedBy: admin, slug: "chez-zawadi" });
    expect(owner).toMatchObject({ email: "zawadi@example.com", unclaimed: true });
    // Only the hash of the link is stored, and the link lasts 7 days.
    expect(claim?.tokenHash).not.toBe(token);
    expect(claim!.expiresAt - claim!._creationTime).toBeGreaterThan(CLAIM_TTL_MS - 5_000);
    expect(sub?.status).toBe("trialing");
    // The shop is already visible: the seller asked for it.
    expect(await t.query(api.public.shopBasics, { slug: "chez-zawadi" })).toMatchObject({ suspended: false });
    // The audit log records it.
    const log = await t.run((ctx) => ctx.db.query("auditLogs").collect());
    expect(log.map((l) => l.action)).toContain("assistedShop.create");
  });

  test("an existing account gets an offer, no claim link", async () => {
    const { t, boss } = await setup();
    const owner = await insertUser(t, "zawadi@example.com");
    expect(await boss.query(api.admin.assistedShops.preview, assistedArgs())).toEqual({ ok: true, mode: "existing" });
    const { shopId, mode, token } = await unclaimedShop(t, boss);
    expect(mode).toBe("existing");
    expect(token).toBeNull();
    expect(await t.run((ctx) => ctx.db.query("shopClaims").collect())).toHaveLength(0);
    const shop = await t.run((ctx) => ctx.db.get("shops", shopId));
    expect(shop).toMatchObject({ ownerId: owner, assistedState: "pendingAcceptance" });
    expect(shop!.offerExpiresAt! - Date.now()).toBeGreaterThan(OFFER_TTL_MS - 60_000);
    expect(await types(t, owner)).toEqual(["assistedShop.offered"]);
    // Hidden from visitors until accepted.
    expect(await t.query(api.public.shopBasics, { slug: "chez-zawadi" })).toBeNull();
    expect(await t.query(api.public.shopBySlug, { slug: "chez-zawadi" })).toBeNull();
  });

  test("the admin sees the same error before creating as the creation gives", async () => {
    const { t, boss } = await setup();
    // The owner already has a shop: one shop per user.
    await sellerWithShop(t, "zawadi@example.com", { slug: "zawadi-1" });
    const preview = await boss.query(api.admin.assistedShops.preview, assistedArgs());
    expect(preview).toEqual({ ok: false, code: "ASSISTED_OWNER_HAS_SHOP" });
    await expect(boss.mutation(api.admin.assistedShops.create, assistedArgs())).rejects.toThrow(/ASSISTED_OWNER_HAS_SHOP/);
    expect(await t.run((ctx) => ctx.db.query("shops").collect())).toHaveLength(1);

    const cases: [Record<string, unknown>, string][] = [
      [{ ownerEmail: "nope" }, "EMAIL_INVALID"],
      [{ slug: "zawadi-1" }, "SLUG_TAKEN"],
      [{ slug: "admin" }, "SLUG_RESERVED"],
      [{ whatsappNumber: "123" }, "PHONE_INVALID"],
      [{ ownerEmail: "boss@vano.app" }, "CANNOT_MODIFY_SELF"],
    ];
    for (const [overrides, code] of cases) {
      const args = assistedArgs({ ownerEmail: "fresh@example.com", ...overrides });
      expect(await boss.query(api.admin.assistedShops.preview, args)).toEqual({ ok: false, code });
      await expect(boss.mutation(api.admin.assistedShops.create, args)).rejects.toThrow(new RegExp(code));
    }
  });

  test("a suspended or unconfirmed account can't be offered a shop; an unclaimed one can't be created twice", async () => {
    const { t, boss } = await setup();
    await t.run((ctx) => ctx.db.insert("users", { email: "sus@example.com", status: "suspended" }));
    expect(await boss.query(api.admin.assistedShops.preview, assistedArgs({ ownerEmail: "sus@example.com" }))).toEqual({
      ok: false,
      code: "ASSISTED_OWNER_SUSPENDED",
    });
    const unverified = await insertUser(t, "unv@example.com");
    await t.run((ctx) =>
      ctx.db.insert("authAccounts", { userId: unverified, provider: "password", providerAccountId: "unv@example.com" }),
    );
    expect(await boss.query(api.admin.assistedShops.preview, assistedArgs({ ownerEmail: "unv@example.com" }))).toEqual({
      ok: false,
      code: "ASSISTED_OWNER_UNVERIFIED",
    });
    await unclaimedShop(t, boss);
    expect(await boss.query(api.admin.assistedShops.preview, assistedArgs({ slug: "autre-nom" }))).toEqual({
      ok: false,
      code: "ASSISTED_OWNER_HAS_SHOP",
    });
  });

  test("only admins with shops.support (not sellers, not other admins)", async () => {
    const { t, ids } = await setup();
    const seller = as(t, await insertUser(t, "seller@x.com"));
    await expect(seller.mutation(api.admin.assistedShops.create, assistedArgs())).rejects.toThrow(/FORBIDDEN/);
    const viewerRole = await insertRole(t, "Shop viewer", ["shops.view"]);
    const viewer = as(t, await insertUserWithRole(t, "v@x.com", viewerRole));
    await expect(viewer.query(api.admin.assistedShops.preview, assistedArgs())).rejects.toThrow(/FORBIDDEN/);
    await expect(viewer.mutation(api.admin.assistedShops.enterSupport, { shopId: "x" as Id<"shops"> })).rejects.toThrow();
    expect(ids.super_admin).toBeDefined();
  });
});

describe("the claim link", () => {
  async function claimable() {
    const ctx = await setup();
    const { shopId, token } = await unclaimedShop(ctx.t, ctx.boss);
    return { ...ctx, shopId, token: token! };
  }

  test("the seller signs up with the address and takes over the shop", async () => {
    const { t, shopId, token, admin } = await claimable();
    expect(await t.query(api.assistedShops.claimPreview, { token })).toMatchObject({
      state: "pending",
      shopName: "Chez Zawadi",
      maskedEmail: expect.not.stringContaining("zawadi@example.com"),
    });
    const placeholder = (await t.run((ctx) => ctx.db.get("shops", shopId)))!.ownerId;
    // A different address can't take it.
    const other = as(t, await insertUser(t, "other@example.com"));
    await expect(other.mutation(api.assistedShops.claimShop, { token })).rejects.toThrow(/CLAIM_EMAIL_MISMATCH/);

    const real = await insertUser(t, "zawadi@example.com");
    // (the placeholder shares the address, the real account is the second row)
    await as(t, real).mutation(api.assistedShops.claimShop, { token });
    const shop = (await t.run((ctx) => ctx.db.get("shops", shopId)))!;
    expect(shop).toMatchObject({ ownerId: real });
    expect(shop.assistedState).toBeUndefined();
    expect(await t.run((ctx) => ctx.db.get("users", placeholder))).toBeNull();
    expect((await t.run((ctx) => ctx.db.get("users", real)))?.activeShopId).toBe(shopId);
    const sub = await t.run((ctx) => ctx.db.query("subscriptions").withIndex("by_shopId", (q) => q.eq("shopId", shopId)).unique());
    expect(sub?.status).toBe("trialing");
    expect(await types(t, admin)).toContain("assistedShop.answered");
    // The link works once.
    expect(await t.query(api.assistedShops.claimPreview, { token })).toMatchObject({ state: "used" });
    await expect(as(t, real).mutation(api.assistedShops.claimShop, { token })).rejects.toThrow(/CLAIM_INVALID|CLAIM_USED/);
  });

  test("expired, cancelled and renewed links", async () => {
    const { t, shopId, token, boss } = await claimable();
    const real = as(t, await insertUser(t, "zawadi@example.com"));
    await t.run(async (ctx) => {
      const claim = (await ctx.db.query("shopClaims").first())!;
      await ctx.db.patch("shopClaims", claim._id, { expiresAt: Date.now() - 1 });
    });
    await expect(real.mutation(api.assistedShops.claimShop, { token })).rejects.toThrow(/CLAIM_EXPIRED/);

    // Renewing gives a new link and a fresh week; the old link stops working.
    const renewed = await boss.mutation(api.admin.assistedShops.renewClaim, { shopId });
    expect(renewed.token).not.toBe(token);
    expect(await t.query(api.assistedShops.claimPreview, { token })).toEqual({ state: "invalid" });
    await boss.mutation(api.admin.assistedShops.revokeClaim, { shopId });
    await expect(real.mutation(api.assistedShops.claimShop, { token: renewed.token })).rejects.toThrow(/CLAIM_REVOKED/);
    // Renewing after cancelling works too, and the owner can still take the shop.
    const again = await boss.mutation(api.admin.assistedShops.renewClaim, { shopId });
    await real.mutation(api.assistedShops.claimShop, { token: again.token });
    // Nothing left to renew once claimed.
    await expect(boss.mutation(api.admin.assistedShops.renewClaim, { shopId })).rejects.toThrow(/NOT_FOUND/);
  });

  test("a claimer who already owns a shop can't take another", async () => {
    const { t, token } = await claimable();
    const { userId } = await sellerWithShop(t, "zawadi@example.com", { slug: "zawadi-own" });
    await expect(as(t, userId).mutation(api.assistedShops.claimShop, { token })).rejects.toThrow(/SHOP_EXISTS/);
  });

  test("with sign-up closed the link lets one account in; no other", async () => {
    const { t, token } = await claimable();
    await t.run((ctx) => ctx.db.insert("platformSettings", { signupEnabled: false }));
    const allowed = await t.run((ctx) => signupAllowed(ctx, "zawadi@example.com", token, Date.now()));
    expect(allowed).toMatchObject({ allowed: true, via: "claim" });
    const nothing = await t.run((ctx) => signupAllowed(ctx, "zawadi@example.com", undefined, Date.now()));
    expect(nothing).toMatchObject({ allowed: false, refusal: "SIGNUP_DISABLED" });
    // Once an account used it, only that account passes.
    await t.run(async (ctx) => {
      const claim = (await ctx.db.query("shopClaims").first())!;
      const claimer = await ctx.db.insert("users", { email: "zawadi@example.com" });
      await ctx.db.patch("shopClaims", claim._id, { claimedBy: claimer });
    });
    expect(await t.run((ctx) => signupAllowed(ctx, "zawadi@example.com", token, Date.now()))).toMatchObject({ allowed: true });
    expect(await t.run((ctx) => signupAllowed(ctx, "intruder@example.com", token, Date.now()))).toMatchObject({
      allowed: false,
      refusal: "INVITE_CLAIMED",
    });
  });
});

describe("a shop offered to an existing account", () => {
  async function offered() {
    const ctx = await setup();
    const owner = await insertUser(ctx.t, "zawadi@example.com");
    const { shopId } = await unclaimedShop(ctx.t, ctx.boss);
    return { ...ctx, owner, me: as(ctx.t, owner), shopId };
  }

  test("until accepted the owner has no seller access to it, but sees the offer", async () => {
    const { me, shopId } = await offered();
    const viewer = await me.query(api.users.viewer, {});
    expect(viewer).toMatchObject({ hasShop: false, pendingOffer: true });
    expect(await me.query(api.assistedShops.offer, {})).toMatchObject({ shopName: "Chez Zawadi" });
    await expect(me.query(api.shops.myShop, {})).resolves.toBeNull();
    // The owner can't open a second shop meanwhile.
    await expect(me.mutation(api.shops.create, shopArgs({ slug: "autre" }))).rejects.toThrow(/SHOP_EXISTS/);
    expect(shopId).toBeDefined();
  });

  test("accepting makes it theirs, live, with a fresh trial", async () => {
    const { t, me, owner, shopId, admin } = await offered();
    await me.mutation(api.assistedShops.acceptOffer, {});
    const shop = (await t.run((ctx) => ctx.db.get("shops", shopId)))!;
    expect(shop.assistedState).toBeUndefined();
    expect(shop.offerExpiresAt).toBeUndefined();
    expect(await me.query(api.users.viewer, {})).toMatchObject({ hasShop: true, pendingOffer: false });
    expect((await t.run((ctx) => ctx.db.get("users", owner)))?.activeShopId).toBe(shopId);
    expect(await t.query(api.public.shopBasics, { slug: "chez-zawadi" })).toMatchObject({ suspended: false });
    expect(await types(t, admin)).toContain("assistedShop.answered");
    await expect(me.mutation(api.assistedShops.acceptOffer, {})).rejects.toThrow(/NOT_FOUND/);
  });

  test("declining deletes the shop, its link is free again, the admin is told", async () => {
    vi.useFakeTimers();
    const { t, me, shopId, admin } = await offered();
    await me.mutation(api.assistedShops.declineOffer, {});
    expect(await t.run((ctx) => ctx.db.get("shops", shopId))).toBeNull();
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await t.query(api.shops.checkSlug, { slug: "chez-zawadi" })).toEqual({ ok: true });
    expect(await types(t, admin)).toContain("assistedShop.answered");
  });

  test("an offer nobody answers is deleted by the hourly sweep", async () => {
    const { t, shopId } = await offered();
    await t.run(async (ctx) => ctx.db.patch("shops", shopId, { offerExpiresAt: Date.now() - 1 }));
    await t.mutation(internal.assistedJobs.sweep, {});
    expect(await t.run((ctx) => ctx.db.get("shops", shopId))).toBeNull();
  });

  test("someone else can't accept or decline it", async () => {
    const { t } = await offered();
    const other = as(t, await insertUser(t, "other@example.com"));
    await expect(other.mutation(api.assistedShops.acceptOffer, {})).rejects.toThrow(/NOT_FOUND/);
    await expect(other.mutation(api.assistedShops.declineOffer, {})).rejects.toThrow(/NOT_FOUND/);
  });
});

describe("support mode", () => {
  test("an admin edits an unclaimed shop; the activity says Shopvano support, never the admin", async () => {
    const { t, boss, admin } = await setup();
    const { shopId } = await unclaimedShop(t, boss);
    await setSubscription(t, shopId, { plan: "business", status: "active", periodEnd: Date.now() + 60 * DAY });
    // Not in support mode: the admin has no shop of their own.
    await expect(boss.mutation(api.products.create, await productArgs(t))).rejects.toThrow();

    await boss.mutation(api.admin.assistedShops.enterSupport, { shopId });
    expect(await boss.query(api.admin.assistedShops.current, {})).toMatchObject({ shopId, allowed: true });
    expect(await boss.query(api.users.viewer, {})).toMatchObject({ shop: { id: shopId, role: "support" } });
    const productId = await boss.mutation(api.products.create, await productArgs(t));
    expect((await t.run((ctx) => ctx.db.get("products", productId)))?.shopId).toBe(shopId);

    const activity = await t.run((ctx) => ctx.db.query("shopActivity").collect());
    expect(activity).toHaveLength(1);
    expect(activity[0]).toMatchObject({ kind: "product.created", viaSupport: true, actorId: admin });
    const listed = await boss.query(api.activity.list, { paginationOpts: { numItems: 10, cursor: null } });
    expect(listed.page[0].actor).toEqual({ label: "", isYou: false, isOwner: false, viaSupport: true });

    await boss.mutation(api.admin.assistedShops.exitSupport, {});
    await expect(boss.mutation(api.products.create, await productArgs(t))).rejects.toThrow();
    const actions = (await t.run((ctx) => ctx.db.query("auditLogs").collect())).map((l) => l.action);
    expect(actions).toEqual(expect.arrayContaining(["support.enter", "support.exit"]));
  });

  test("support never reaches billing, the team or protected changes, and takes no team seat", async () => {
    const { t, boss, admin } = await setup();
    const { shopId } = await unclaimedShop(t, boss);
    await setSubscription(t, shopId, { plan: "business", status: "active", periodEnd: Date.now() + 60 * DAY });
    await boss.mutation(api.admin.assistedShops.enterSupport, { shopId });
    await expect(boss.mutation(api.team.createInvite, { role: "viewer", language: "en" })).rejects.toThrow(/FORBIDDEN/);
    await expect(boss.query(api.billing.mine, {})).rejects.toThrow(/FORBIDDEN/);
    await expect(
      boss.mutation(api.changeRequests.create, { field: "name", newValue: "Autre nom", reason: "Raison suffisante pour changer" }),
    ).rejects.toThrow(/FORBIDDEN/);
    expect(await t.run((ctx) => ctx.db.query("shopMembers").collect())).toHaveLength(0);
    expect(admin).toBeDefined();
  });

  test("only while the shop lets support in: ordinary shops, grants, revoking and expiry", async () => {
    const { t, boss, admin } = await setup();
    const { userId: ownerId, shopId } = await sellerWithShop(t, "owner@x.com", { slug: "ordinary" });
    const owner = as(t, ownerId);
    await expect(boss.mutation(api.admin.assistedShops.enterSupport, { shopId })).rejects.toThrow(/SUPPORT_NOT_ALLOWED/);

    // The owner turns it on for 7 days.
    const until = await owner.mutation(api.assistedShops.enableSupport, {});
    expect(until - Date.now()).toBeGreaterThan(SUPPORT_GRANT_MS - 60_000);
    await boss.mutation(api.admin.assistedShops.enterSupport, { shopId });
    await boss.mutation(api.products.create, await productArgs(t));
    // The owner is told once a day, whatever the number of edits.
    await boss.mutation(api.products.create, await productArgs(t, { name: "Autre" }));
    expect((await types(t, ownerId)).filter((x) => x === "support.edited")).toHaveLength(1);

    // Revoked: refused at once, even with support mode still on.
    await owner.mutation(api.assistedShops.disableSupport, {});
    await expect(boss.mutation(api.products.create, await productArgs(t))).rejects.toThrow();
    await expect(boss.mutation(api.admin.assistedShops.enterSupport, { shopId })).rejects.toThrow(/SUPPORT_NOT_ALLOWED/);

    // Expired: same, and the sweep tells the owner.
    await owner.mutation(api.assistedShops.enableSupport, {});
    await t.run((ctx) => ctx.db.patch("shops", shopId, { supportUntil: Date.now() - 1 }));
    await expect(boss.mutation(api.products.create, await productArgs(t))).rejects.toThrow();
    await t.mutation(internal.assistedJobs.sweep, {});
    expect((await t.run((ctx) => ctx.db.get("shops", shopId)))?.supportUntil).toBeUndefined();
    expect(await types(t, ownerId)).toContain("support.grantEnded");
    expect(admin).toBeDefined();
  });

  test("an admin can't enter a shop they own or belong to; sellers get nothing from supportShopId", async () => {
    const { t, boss, admin } = await setup();
    const { shopId } = await unclaimedShop(t, boss);
    // A seller (no shops.support) with supportShopId set directly still has no access.
    const { userId: sellerId } = await sellerWithShop(t, "seller@x.com", { slug: "mine" });
    await t.run((ctx) => ctx.db.patch("users", sellerId, { supportShopId: shopId }));
    const viewer = await as(t, sellerId).query(api.users.viewer, {});
    expect(viewer?.shop?.role).toBe("owner");
    expect(viewer?.shop?.name).toBe("Chez Amani");
    // An admin who joined the shop as a member can't use support mode on it.
    await t.run((ctx) =>
      ctx.db.insert("shopMembers", { shopId, userId: admin, role: "viewer", status: "active", invitedBy: admin, joinedAt: Date.now() }),
    );
    await expect(boss.mutation(api.admin.assistedShops.enterSupport, { shopId })).rejects.toThrow(/CANNOT_MODIFY_SELF/);
  });

  test("Let Shopvano help me is the owner's alone, and logged", async () => {
    const { t, boss } = await setup();
    const { userId, shopId } = await sellerWithShop(t, "owner@x.com", { slug: "ordinary" });
    await setSubscription(t, shopId, { plan: "business", status: "active", periodEnd: Date.now() + 60 * DAY });
    const owner = as(t, userId);
    await owner.mutation(api.assistedShops.enableSupport, {});
    expect(await owner.query(api.assistedShops.supportStatus, {})).toMatchObject({ isOwner: true });
    await owner.mutation(api.assistedShops.disableSupport, {});
    const kinds = (await t.run((ctx) => ctx.db.query("shopActivity").collect())).map((a) => a.kind);
    expect(kinds).toEqual(["support.enabled", "support.disabled"]);
    // A team manager can't turn it on.
    const { token } = await owner.mutation(api.team.createInvite, { role: "manager", language: "en" });
    const manager = as(t, await insertUser(t, "manager@x.com"));
    await manager.mutation(api.team.acceptInvite, { token });
    await expect(manager.mutation(api.assistedShops.enableSupport, {})).rejects.toThrow(/FORBIDDEN/);
    expect(boss).toBeDefined();
  });
});

describe("deleting an unclaimed shop", () => {
  test("the placeholder account and claim rows go with it", async () => {
    vi.useFakeTimers();
    const { t, boss } = await setup();
    const { shopId } = await unclaimedShop(t, boss);
    await boss.mutation(api.admin.shops.remove, { shopId });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await t.run((ctx) => ctx.db.query("shopClaims").collect())).toHaveLength(0);
    expect(await t.run((ctx) => ctx.db.query("users").collect())).toHaveLength(1);
    // The address can get a new assisted shop again.
    expect(await boss.query(api.admin.assistedShops.preview, assistedArgs())).toEqual({ ok: true, mode: "new" });
  });
});
