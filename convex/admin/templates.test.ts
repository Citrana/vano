import { beforeEach, afterEach, describe, expect, test, vi } from "vitest";
import { api } from "../_generated/api";
import type { TemplateId } from "../lib/templates/registry";
import { as, builtInRoles, insertRole, insertUserWithRole, newTest, sellerWithShop, type T } from "../lib/test.utils";

/** CLAUDE.md "Shop templates": an admin switches templates off for sellers. */

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-11T12:00:00Z"));
});
afterEach(() => vi.useRealTimers());

async function world(t: T) {
  const ids = await builtInRoles(t);
  const admin = as(t, await insertUserWithRole(t, "boss@vano.app", ids.super_admin));
  const seller = await sellerWithShop(t, "amani@shop.cd", { slug: "chez-amani", name: "Chez Amani" });
  return { ids, admin, amani: as(t, seller.userId), shopId: seller.shopId };
}

const audits = (t: T) => t.run((ctx) => ctx.db.query("auditLogs").collect());
const off = (admin: ReturnType<typeof as>, ...ids: TemplateId[]) =>
  Promise.all(ids.map((template) => admin.mutation(api.admin.templates.setAvailable, { template, available: false })));
async function draftWith(seller: ReturnType<typeof as>, template: TemplateId) {
  const { editing } = await seller.query(api.shopLooks.mine, {});
  return seller.mutation(api.shopLooks.saveDraft, { look: { ...editing, template } });
}

describe("admin.templates", () => {
  test("only a holder of templates.manage may list or switch", async () => {
    const t = newTest();
    const { ids, amani } = await world(t);
    const other = as(t, await insertUserWithRole(t, "mod@vano.app", await insertRole(t, "moderator", ["dashboard.view"])));
    void ids;
    await expect(amani.query(api.admin.templates.list, {})).rejects.toThrow();
    await expect(other.query(api.admin.templates.list, {})).rejects.toThrow();
    await expect(other.mutation(api.admin.templates.setAvailable, { template: "metro", available: false })).rejects.toThrow();
    await expect(t.query(api.admin.templates.list, {})).rejects.toThrow();
  });

  test("switching is stored, logged once, and a repeat does nothing", async () => {
    const t = newTest();
    const { admin } = await world(t);
    await off(admin, "metro");
    await off(admin, "metro");
    const { templates } = await admin.query(api.admin.templates.list, {});
    expect(templates.map((x) => [x.id, x.available])).toEqual([["metro", false], ["aura", true], ["ember", true], ["volt", true]]);
    expect((await audits(t)).filter((a) => a.action === "templates.availability")).toHaveLength(1);
    await admin.mutation(api.admin.templates.setAvailable, { template: "metro", available: true });
    expect((await admin.query(api.admin.templates.list, {})).templates[0].available).toBe(true);
  });

  test("the last enabled template and Classic can't be switched off", async () => {
    const t = newTest();
    const { admin } = await world(t);
    await off(admin, "metro", "aura", "ember");
    await expect(off(admin, "volt")).rejects.toThrow(/TEMPLATE_LAST_ENABLED/);
    await expect(admin.mutation(api.admin.templates.setAvailable, { template: "classic", available: false })).rejects.toThrow(/TEMPLATE_LAST_ENABLED/);
  });

  test("counts the shops on each template", async () => {
    const t = newTest();
    const { admin, amani } = await world(t);
    await draftWith(amani, "metro");
    await amani.mutation(api.shopLooks.publish, {});
    const { templates } = await admin.query(api.admin.templates.list, {});
    expect(templates.find((x) => x.id === "metro")?.shops).toBe(1);
    expect(templates.find((x) => x.id === "aura")?.shops).toBe(0);
  });

  test("the general settings save keeps the switched-off list", async () => {
    const t = newTest();
    const { admin } = await world(t);
    await off(admin, "volt");
    await admin.mutation(api.admin.settings.update, { signupEnabled: false, announcementEn: "", announcementFr: "", templateApproval: true });
    expect((await admin.query(api.admin.templates.list, {})).templates.find((x) => x.id === "volt")?.available).toBe(false);
  });
});

describe("sellers and a switched-off template", () => {
  test("can't newly pick it: draft, request, and the picker list", async () => {
    const t = newTest();
    const { admin, amani } = await world(t);
    await off(admin, "metro");
    await expect(draftWith(amani, "metro")).rejects.toThrow(/TEMPLATE_UNAVAILABLE/);
    await expect(amani.mutation(api.templateRequests.submit, { template: "metro" })).rejects.toThrow(/TEMPLATE_UNAVAILABLE/);
    expect((await amani.query(api.shopLooks.mine, {})).availableTemplates).toEqual(["classic", "aura", "ember", "volt"]);
    await draftWith(amani, "aura");
  });

  test("a shop already on it keeps it and still lists it", async () => {
    const t = newTest();
    const { admin, amani, shopId } = await world(t);
    await draftWith(amani, "metro");
    await amani.mutation(api.shopLooks.publish, {});
    await off(admin, "metro");
    expect((await amani.query(api.shopLooks.mine, {})).availableTemplates).toContain("metro");
    await draftWith(amani, "metro");
    await amani.mutation(api.shopLooks.publish, {});
    const row = await t.run((ctx) => ctx.db.query("shopLooks").withIndex("by_shopId", (q) => q.eq("shopId", shopId)).unique());
    expect(row?.published?.template).toBe("metro");
  });

  test("a request made before the switch-off can still be approved", async () => {
    const t = newTest();
    const { admin, amani, shopId } = await world(t);
    await draftWith(amani, "classic");
    await amani.mutation(api.shopLooks.publish, {});
    const requestId = await amani.mutation(api.templateRequests.submit, { template: "ember" });
    await off(admin, "ember");
    expect((await admin.query(api.admin.templates.list, {})).templates.find((x) => x.id === "ember")?.pendingRequests).toBe(1);
    await admin.mutation(api.admin.templateRequests.approve, { requestId });
    const row = await t.run((ctx) => ctx.db.query("shopLooks").withIndex("by_shopId", (q) => q.eq("shopId", shopId)).unique());
    expect(row?.published?.template).toBe("ember");
  });

  test("Shopvano support can still set it", async () => {
    const t = newTest();
    const { admin, amani, shopId } = await world(t);
    await off(admin, "metro");
    await amani.mutation(api.assistedShops.enableSupport, {});
    await admin.mutation(api.admin.assistedShops.enterSupport, { shopId });
    await draftWith(admin, "metro");
    await admin.mutation(api.shopLooks.publish, {});
    const row = await t.run((ctx) => ctx.db.query("shopLooks").withIndex("by_shopId", (q) => q.eq("shopId", shopId)).unique());
    expect(row?.published?.template).toBe("metro");
  });
});
