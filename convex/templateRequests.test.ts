import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { TeamRole } from "./lib/team";
import type { TemplateId } from "./lib/templates/registry";
import { needsTemplateReview } from "./lib/templates/requests";
import {
  as,
  builtInRoles,
  insertRole,
  insertUser,
  insertUserWithRole,
  newTest,
  sellerWithShop,
  setSubscription,
  type T,
} from "./lib/test.utils";

/** CLAUDE.md "Shop templates": switching a live shop's template is reviewed by a Shopvano admin. */

const DAY = 86_400_000;
const page = { numItems: 20, cursor: null };

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-11T12:00:00Z"));
  vi.stubEnv("SITE_URL", "https://vano.test");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

type Seller = ReturnType<typeof as>;

const rowOf = (t: T, shopId: Id<"shops">) =>
  t.run((ctx) => ctx.db.query("shopLooks").withIndex("by_shopId", (q) => q.eq("shopId", shopId)).unique());
const liveOf = async (t: T, shopId: Id<"shops">) => (await rowOf(t, shopId))?.published?.template ?? "classic";
const requests = (t: T) => t.run((ctx) => ctx.db.query("templateRequests").collect());
const kinds = async (t: T) => (await t.run((ctx) => ctx.db.query("shopActivity").collect())).map((a) => a.kind);
const audits = async (t: T) => (await t.run((ctx) => ctx.db.query("auditLogs").collect())).map((a) => a.action);
const notifications = async (t: T) =>
  (await t.run((ctx) => ctx.db.query("notifications").collect())).map((n) => ({ userId: n.userId, type: n.data.type }));
const scheduled = async (t: T) =>
  (await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect())).filter((f) => f.name === "emails/send:deliver");

/** Publishes a template the way the editor does. */
async function publishTemplate(seller: Seller, template: TemplateId) {
  const { editing } = await seller.query(api.shopLooks.mine, {});
  await seller.mutation(api.shopLooks.saveDraft, { look: { ...editing, template } });
  await seller.mutation(api.shopLooks.publish, {});
}

/** A shop that has already published (so switching is reviewed), and an admin. */
async function world(t: T) {
  const ids = await builtInRoles(t);
  const admin = await insertUserWithRole(t, "boss@vano.app", ids.super_admin);
  const amani = await sellerWithShop(t, "amani@shop.cd", { slug: "chez-amani", name: "Chez Amani" });
  const seller = as(t, amani.userId);
  await publishTemplate(seller, "classic");
  return { adminId: admin, admin: as(t, admin), seller, ...amani };
}

async function member(t: T, owner: Seller, shopId: Id<"shops">, role: TeamRole) {
  await setSubscription(t, shopId, { plan: "business", status: "active", periodEnd: Date.now() + 60 * DAY });
  const { token } = await owner.mutation(api.team.createInvite, { role, language: "en" });
  const userId = await insertUser(t, `${role}@team.cd`);
  await as(t, userId).mutation(api.team.acceptInvite, { token });
  return as(t, userId);
}

describe("needsTemplateReview", () => {
  const review = { approvalOn: true, firstTemplateOpen: false, templatesEntitled: true };

  test("only a real switch on a live shop, while the setting is on", () => {
    expect(needsTemplateReview(review, "classic", "metro")).toBe(true);
    expect(needsTemplateReview(review, "metro", "classic")).toBe(true);
    expect(needsTemplateReview(review, "metro", "metro")).toBe(false);
    expect(needsTemplateReview({ ...review, approvalOn: false }, "classic", "metro")).toBe(false);
    expect(needsTemplateReview({ ...review, firstTemplateOpen: true }, "classic", "metro")).toBe(false);
  });

  test("going to Classic without the plan changes nothing visitors see", () => {
    expect(needsTemplateReview({ ...review, templatesEntitled: false }, "metro", "classic")).toBe(false);
    expect(needsTemplateReview({ ...review, templatesEntitled: false }, "metro", "aura")).toBe(true);
  });
});

describe("first template", () => {
  test("a new shop's first publish is instant, the next switch is not", async () => {
    const t = newTest();
    const { userId, shopId } = await sellerWithShop(t);
    const seller = as(t, userId);
    await publishTemplate(seller, "metro");
    expect(await liveOf(t, shopId)).toBe("metro");
    expect((await t.run((ctx) => ctx.db.get("shops", shopId)))?.firstTemplateOpen).toBeUndefined();

    await publishTemplate(seller, "aura").catch(() => {});
    expect(await liveOf(t, shopId)).toBe("metro");
    expect((await seller.query(api.shopLooks.mine, {})).editing.template).toBe("metro");
  });

  test("submitting while the first template is still open is refused", async () => {
    const t = newTest();
    const { userId } = await sellerWithShop(t);
    await expect(as(t, userId).mutation(api.templateRequests.submit, { template: "metro" })).rejects.toThrow(
      /TEMPLATE_REVIEW_NOT_NEEDED/,
    );
  });
});

describe("requests", () => {
  test("submit keeps the shop as it is, notifies admins and logs", async () => {
    const t = newTest();
    const w = await world(t);
    const requestId = await w.seller.mutation(api.templateRequests.submit, { template: "metro" });

    expect(await liveOf(t, w.shopId)).toBe("classic");
    const mine = await w.seller.query(api.shopLooks.mine, {});
    expect(mine.templateSwitch.pending).toMatchObject({ requestId, template: "metro" });
    expect(await notifications(t)).toContainEqual({ userId: w.adminId, type: "templateRequest.submitted" });
    expect(await kinds(t)).toContain("template.requested");
    expect(await audits(t)).toContain("templateRequest.created");
    await expect(w.seller.mutation(api.templateRequests.submit, { template: "aura" })).rejects.toThrow(/TEMPLATE_REQUEST_PENDING/);
  });

  test("the editor can't publish around a review; other edits still publish", async () => {
    const t = newTest();
    const w = await world(t);
    await w.seller.mutation(api.shopLooks.saveDraft, { look: { v: 1, preset: "blush", template: "metro", overrides: {} } });
    expect((await rowOf(t, w.shopId))?.draft?.template).toBeUndefined();
    await w.seller.mutation(api.shopLooks.publish, {});
    expect(await liveOf(t, w.shopId)).toBe("classic");
    expect((await rowOf(t, w.shopId))?.published?.preset).toBe("blush");
  });

  test("the same template, a plan without templates, and cancelling", async () => {
    const t = newTest();
    const w = await world(t);
    await expect(w.seller.mutation(api.templateRequests.submit, { template: "classic" })).rejects.toThrow(/TEMPLATE_REQUEST_SAME/);
    const requestId = await w.seller.mutation(api.templateRequests.submit, { template: "metro" });
    await w.seller.mutation(api.templateRequests.cancel, { requestId });
    expect((await requests(t))[0].status).toBe("cancelled");
    await expect(w.seller.mutation(api.templateRequests.cancel, { requestId })).rejects.toThrow(/REQUEST_NOT_PENDING/);
    await expect(w.admin.mutation(api.admin.templateRequests.approve, { requestId })).rejects.toThrow(/REQUEST_NOT_PENDING/);

    await setSubscription(t, w.shopId, { plan: "free", status: "free" });
    await expect(w.seller.mutation(api.templateRequests.submit, { template: "metro" })).rejects.toThrow(/PLAN_FEATURE_LOCKED/);
  });

  test("owner and Managers only; another shop's request is NOT_FOUND", async () => {
    const t = newTest();
    const w = await world(t);
    const editor = await member(t, w.seller, w.shopId, "editor");
    await expect(editor.mutation(api.templateRequests.submit, { template: "metro" })).rejects.toThrow(/FORBIDDEN/);
    const manager = await member(t, w.seller, w.shopId, "manager");
    const requestId = await manager.mutation(api.templateRequests.submit, { template: "metro" });
    await expect(editor.mutation(api.templateRequests.cancel, { requestId })).rejects.toThrow(/FORBIDDEN/);

    const other = await sellerWithShop(t, "zawadi@shop.ke", { slug: "zawadi", name: "Zawadi" });
    await expect(as(t, other.userId).mutation(api.templateRequests.cancel, { requestId })).rejects.toThrow(/NOT_FOUND/);
    await expect(as(t, other.userId).mutation(api.templateRequests.revert, { requestId })).rejects.toThrow(/NOT_FOUND/);
  });
});

describe("admin decisions", () => {
  test("approve switches the template, keeps the data, tells the seller", async () => {
    const t = newTest();
    const w = await world(t);
    const { editing } = await w.seller.query(api.shopLooks.mine, {});
    const highlights = [{ icon: "truck" as const, title: "Delivery", text: "Same day" }];
    await w.seller.mutation(api.shopLooks.saveDraft, { look: { ...editing, overrides: { highlights } } });
    await w.seller.mutation(api.shopLooks.publish, {});
    const requestId = await w.seller.mutation(api.templateRequests.submit, { template: "metro" });

    const detail = await w.admin.query(api.admin.templateRequests.get, { requestId });
    expect(detail?.preview?.look.template).toBe("metro");
    expect(detail?.planAllows).toBe(true);

    await w.admin.mutation(api.admin.templateRequests.approve, { requestId });
    expect(await liveOf(t, w.shopId)).toBe("metro");
    expect((await rowOf(t, w.shopId))?.published?.overrides.highlights).toEqual(highlights);
    expect(await notifications(t)).toContainEqual({ userId: w.userId, type: "templateRequest.approved" });
    // The welcome email and the decision.
    expect(await scheduled(t)).toHaveLength(2);
    expect(await kinds(t)).toContain("template.switched");
    expect(await audits(t)).toContain("templateRequest.approved");
  });

  test("reject needs a reason, which the seller sees; the shop doesn't change", async () => {
    const t = newTest();
    const w = await world(t);
    const requestId = await w.seller.mutation(api.templateRequests.submit, { template: "metro" });
    await expect(w.admin.mutation(api.admin.templateRequests.reject, { requestId, reason: "no" })).rejects.toThrow(/REASON_INVALID/);
    await w.admin.mutation(api.admin.templateRequests.reject, { requestId, reason: "Add product photos first." });

    expect(await liveOf(t, w.shopId)).toBe("classic");
    const mine = await w.seller.query(api.shopLooks.mine, {});
    expect(mine.templateSwitch).toMatchObject({ pending: null, rejected: { template: "metro", reason: "Add product photos first." } });
    expect(await notifications(t)).toContainEqual({ userId: w.userId, type: "templateRequest.rejected" });
    expect(await scheduled(t)).toHaveLength(2);
    expect(await audits(t)).toContain("templateRequest.rejected");
  });

  test("view and decide permissions, plan and suspension", async () => {
    const t = newTest();
    const w = await world(t);
    const requestId = await w.seller.mutation(api.templateRequests.submit, { template: "metro" });
    const viewerId = await insertUserWithRole(t, "v@vano.app", await insertRole(t, "Viewer", ["templateRequests.view"]));
    const viewer = as(t, viewerId);
    expect((await viewer.query(api.admin.templateRequests.list, { paginationOpts: page })).page).toHaveLength(1);
    await expect(viewer.mutation(api.admin.templateRequests.approve, { requestId })).rejects.toThrow(/FORBIDDEN/);
    await expect(w.seller.query(api.admin.templateRequests.list, { paginationOpts: page })).rejects.toThrow(/FORBIDDEN/);

    await t.run((ctx) => ctx.db.patch("shops", w.shopId, { status: "suspended" }));
    await expect(w.admin.mutation(api.admin.templateRequests.approve, { requestId })).rejects.toThrow(/SHOP_SUSPENDED/);
    await t.run((ctx) => ctx.db.patch("shops", w.shopId, { status: "active" }));
    await setSubscription(t, w.shopId, { plan: "free", status: "free" });
    await expect(w.admin.mutation(api.admin.templateRequests.approve, { requestId })).rejects.toThrow(/PLAN_FEATURE_LOCKED/);

  });

  test("a super admin decides their own shop's requests, and it's logged as such", async () => {
    const t = newTest();
    const w = await world(t);
    await t.run((ctx) => ctx.db.patch("shops", w.shopId, { ownerId: w.adminId }));
    await t.run((ctx) => ctx.db.patch("users", w.adminId, { activeShopId: w.shopId }));
    const ownDetails = async () =>
      (await t.run((ctx) => ctx.db.query("auditLogs").collect()))
        .filter((a) => a.action === "templateRequest.approved" || a.action === "templateRequest.rejected")
        .map((a) => a.details?.ownShop);

    const first = await w.admin.mutation(api.templateRequests.submit, { template: "metro" });
    expect((await w.admin.query(api.admin.templateRequests.get, { requestId: first }))?.isOwnShop).toBe(true);
    await w.admin.mutation(api.admin.templateRequests.reject, { requestId: first, reason: "Not ready yet" });
    const second = await w.admin.mutation(api.templateRequests.submit, { template: "metro" });
    await w.admin.mutation(api.admin.templateRequests.approve, { requestId: second });

    expect(await liveOf(t, w.shopId)).toBe("metro");
    expect(await ownDetails()).toEqual([true, true]);
  });

  test("deciding your own shop needs decideOwn, as owner or team member", async () => {
    const t = newTest();
    const w = await world(t);
    const roleId = await insertRole(t, "Reviewer", ["templateRequests.view", "templateRequests.decide"]);
    const reviewerId = await insertUserWithRole(t, "r@vano.app", roleId);
    const reviewer = as(t, reviewerId);
    const requestId = await w.seller.mutation(api.templateRequests.submit, { template: "metro" });
    await t.run((ctx) => ctx.db.insert("shopMembers", { shopId: w.shopId, userId: reviewerId, role: "viewer", status: "active", invitedBy: w.userId, joinedAt: Date.now() }));

    expect((await reviewer.query(api.admin.templateRequests.get, { requestId }))?.isOwnShop).toBe(true);
    await expect(reviewer.mutation(api.admin.templateRequests.approve, { requestId })).rejects.toThrow(/CANNOT_MODIFY_SELF/);
    await expect(reviewer.mutation(api.admin.templateRequests.reject, { requestId, reason: "No thanks" })).rejects.toThrow(
      /CANNOT_MODIFY_SELF/,
    );
  });

  test("an approved Aura shop without hero cards can still publish other edits", async () => {
    const t = newTest();
    const w = await world(t);
    const requestId = await w.seller.mutation(api.templateRequests.submit, { template: "aura" });
    await w.admin.mutation(api.admin.templateRequests.approve, { requestId });
    const { editing } = await w.seller.query(api.shopLooks.mine, {});
    await w.seller.mutation(api.shopLooks.saveDraft, { look: { ...editing, preset: "blush" } });
    await w.seller.mutation(api.shopLooks.publish, {});
    expect(await liveOf(t, w.shopId)).toBe("aura");
    expect((await rowOf(t, w.shopId))?.published?.preset).toBe("blush");
  });
});

describe("revert", () => {
  async function approved(t: T) {
    const w = await world(t);
    const requestId = await w.seller.mutation(api.templateRequests.submit, { template: "metro" });
    await w.admin.mutation(api.admin.templateRequests.approve, { requestId });
    return { ...w, requestId };
  }

  test("goes back at once within 7 days, with the added sections removed", async () => {
    const t = newTest();
    const w = await approved(t);
    expect((await rowOf(t, w.shopId))?.published?.overrides.sections).toBeDefined();
    expect((await w.seller.query(api.shopLooks.mine, {})).templateSwitch.revert).toMatchObject({ template: "classic" });

    vi.advanceTimersByTime(6 * DAY);
    await w.seller.mutation(api.templateRequests.revert, { requestId: w.requestId });
    expect(await liveOf(t, w.shopId)).toBe("classic");
    expect((await rowOf(t, w.shopId))?.published?.overrides.sections).toBeUndefined();
    await expect(w.seller.mutation(api.templateRequests.revert, { requestId: w.requestId })).rejects.toThrow(
      /TEMPLATE_REVERT_UNAVAILABLE/,
    );
    expect(await kinds(t)).toContain("template.reverted");
    expect(await audits(t)).toContain("templateRequest.reverted");
  });

  test("ends after 7 days", async () => {
    const t = newTest();
    const w = await approved(t);
    vi.advanceTimersByTime(7 * DAY + 1);
    await expect(w.seller.mutation(api.templateRequests.revert, { requestId: w.requestId })).rejects.toThrow(
      /TEMPLATE_REVERT_UNAVAILABLE/,
    );
    await t.mutation(internal.templateRequests.endRevert, { requestId: w.requestId });
    expect((await w.seller.query(api.shopLooks.mine, {})).templateSwitch.revert).toBeNull();
  });

  test("an admin's reset to the free look ends it", async () => {
    const t = newTest();
    const w = await approved(t);
    await w.admin.mutation(api.admin.shopLooks.reset, { shopId: w.shopId, scope: "all", reason: "Misleading banner" });
    await expect(w.seller.mutation(api.templateRequests.revert, { requestId: w.requestId })).rejects.toThrow(
      /TEMPLATE_REVERT_UNAVAILABLE/,
    );
  });
});

describe("approval turned off", () => {
  test("switching is instant, cancels the pending request and is logged", async () => {
    const t = newTest();
    const w = await world(t);
    await w.seller.mutation(api.templateRequests.submit, { template: "aura" });
    await w.admin.mutation(api.admin.settings.update, {
      signupEnabled: true,
      announcementEn: "",
      announcementFr: "",
      templateApproval: false,
    });
    expect((await w.admin.query(api.admin.settings.get, {})).templateApproval).toBe(false);

    await publishTemplate(w.seller, "metro");
    expect(await liveOf(t, w.shopId)).toBe("metro");
    expect((await requests(t))[0].status).toBe("cancelled");
    expect(await kinds(t)).toContain("template.switched");
    await expect(w.seller.mutation(api.templateRequests.submit, { template: "aura" })).rejects.toThrow(/TEMPLATE_REVIEW_NOT_NEEDED/);
  });
});

describe("deleting a shop", () => {
  test("purges its template requests", async () => {
    const t = newTest();
    const w = await world(t);
    await w.seller.mutation(api.templateRequests.submit, { template: "metro" });
    await w.admin.mutation(api.admin.shops.remove, { shopId: w.shopId });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await requests(t)).toHaveLength(0);
  });
});
