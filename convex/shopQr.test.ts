import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import { DEFAULT_QR } from "./lib/shopQr";
import { as, insertUser, newTest, sellerWithShop, setSubscription, type T } from "./lib/test.utils";
import type { TeamRole } from "./lib/team";

const DAY = 86_400_000;

beforeEach(() => {
  vi.stubEnv("SITE_URL", "http://localhost:3000");
});
afterEach(() => vi.unstubAllEnvs());

const PRETTY = { fg: "#1a1a2e", bg: "#fff7ed", frame: "scan" as const, showName: true, logo: false };

async function pro(t: T, email = "owner@shop.cd", slug = "chez-amani") {
  const { userId, shopId } = await sellerWithShop(t, email, { slug });
  await setSubscription(t, shopId, { plan: "business", status: "active", periodEnd: Date.now() + 60 * DAY });
  return { userId, shopId, me: as(t, userId) };
}

async function free(t: T, email = "free@shop.cd", slug = "free-shop") {
  const { userId, shopId } = await sellerWithShop(t, email, { slug });
  await setSubscription(t, shopId, { plan: "free", status: "free" });
  return { userId, shopId, me: as(t, userId) };
}

async function member(t: T, owner: ReturnType<typeof as>, role: TeamRole, email: string) {
  const { token } = await owner.mutation(api.team.createInvite, { role, language: "en" });
  const userId = await insertUser(t, email);
  const me = as(t, userId);
  await me.mutation(api.team.acceptInvite, { token });
  return me;
}

describe("shopQr.mine", () => {
  test("defaults to dark on light, with the shop's link data", async () => {
    const t = newTest();
    const { me } = await pro(t);
    const data = await me.query(api.shopQr.mine, {});
    expect(data).toMatchObject({ slug: "chez-amani", design: DEFAULT_QR, hasSaved: false, canCustomize: true, oldLinkEndsAt: null });
  });

  test("a signed-out caller is refused", async () => {
    const t = newTest();
    await pro(t);
    await expect(t.query(api.shopQr.mine, {})).rejects.toThrow(/NOT_AUTHENTICATED/);
  });

  test("Free shows the basic code even if a richer design was saved before", async () => {
    const t = newTest();
    const { me, shopId } = await pro(t);
    await me.mutation(api.shopQr.save, { design: PRETTY });
    await setSubscription(t, shopId, { plan: "free", status: "free" });
    const data = await me.query(api.shopQr.mine, {});
    expect(data.canCustomize).toBe(false);
    expect(data.saved).toMatchObject(PRETTY);
    expect(data.design).toEqual(DEFAULT_QR);
  });

  test("reports an old link that still redirects", async () => {
    const t = newTest();
    const { me, shopId } = await pro(t);
    const endsAt = Date.now() + 30 * DAY;
    await t.run((ctx) => ctx.db.insert("slugRedirects", { fromSlug: "old-name", shopId, expiresAt: endsAt }));
    expect((await me.query(api.shopQr.mine, {})).oldLinkEndsAt).toBe(endsAt);
  });
});

describe("shopQr.save", () => {
  test("saves and updates one row, and logs it", async () => {
    const t = newTest();
    const { me } = await pro(t);
    await me.mutation(api.shopQr.save, { design: PRETTY });
    await me.mutation(api.shopQr.save, { design: { ...PRETTY, frame: "whatsapp", fg: "#112233" } });
    const rows = await t.run((ctx) => ctx.db.query("shopQr").collect());
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ frame: "whatsapp", fg: "#112233" });
    const kinds = (await t.run((ctx) => ctx.db.query("shopActivity").collect())).map((r) => r.kind);
    expect(kinds.filter((k) => k === "shop.qrSaved")).toHaveLength(2);
  });

  test("refuses colours that may not scan, and bad hex", async () => {
    const t = newTest();
    const { me } = await pro(t);
    await expect(me.mutation(api.shopQr.save, { design: { ...PRETTY, fg: "#cccccc", bg: "#ffffff" } })).rejects.toThrow(/QR_LOW_CONTRAST/);
    await expect(me.mutation(api.shopQr.save, { design: { ...PRETTY, fg: "#ffffff", bg: "#000000" } })).rejects.toThrow(/QR_LOW_CONTRAST/);
    await expect(me.mutation(api.shopQr.save, { design: { ...PRETTY, fg: "pink" } })).rejects.toThrow(/QR_COLOR_INVALID/);
    expect(await t.run((ctx) => ctx.db.query("shopQr").collect())).toEqual([]);
  });

  test("Free can save the basic code (name choice) but not colours, frame or logo", async () => {
    const t = newTest();
    const { me } = await free(t);
    await me.mutation(api.shopQr.save, { design: { ...DEFAULT_QR, showName: false } });
    expect((await me.query(api.shopQr.mine, {})).design.showName).toBe(false);
    await expect(me.mutation(api.shopQr.save, { design: PRETTY })).rejects.toThrow(/PLAN_FEATURE_LOCKED/);
    await expect(me.mutation(api.shopQr.save, { design: { ...DEFAULT_QR, frame: "scan" } })).rejects.toThrow(/PLAN_FEATURE_LOCKED/);
    await expect(me.mutation(api.shopQr.save, { design: { ...DEFAULT_QR, logo: true } })).rejects.toThrow(/PLAN_FEATURE_LOCKED/);
  });

  test("a suspended shop is read-only", async () => {
    const t = newTest();
    const { me, shopId } = await pro(t);
    await t.run((ctx) => ctx.db.patch("shops", shopId, { status: "suspended" }));
    await expect(me.mutation(api.shopQr.save, { design: PRETTY })).rejects.toThrow(/SHOP_SUSPENDED/);
  });

  test("each shop has its own design", async () => {
    const t = newTest();
    const a = await pro(t, "a@shop.cd", "shop-a");
    const b = await pro(t, "b@shop.cd", "shop-b");
    await a.me.mutation(api.shopQr.save, { design: PRETTY });
    expect((await b.me.query(api.shopQr.mine, {})).hasSaved).toBe(false);
    expect((await a.me.query(api.shopQr.mine, {})).saved).toMatchObject(PRETTY);
  });
});

describe("roles", () => {
  test("owner and Manager can; Seller, Editor and Viewer can't", async () => {
    const t = newTest();
    const { me: owner } = await pro(t);
    const manager = await member(t, owner, "manager", "manager@team.cd");
    await manager.mutation(api.shopQr.save, { design: PRETTY });
    expect((await manager.query(api.shopQr.mine, {})).saved).toMatchObject(PRETTY);
    for (const role of ["seller", "editor", "viewer"] as const) {
      const other = await member(t, owner, role, `${role}@team.cd`);
      await expect(other.query(api.shopQr.mine, {})).rejects.toThrow(/FORBIDDEN/);
      await expect(other.mutation(api.shopQr.save, { design: PRETTY })).rejects.toThrow(/FORBIDDEN/);
    }
  });
});
