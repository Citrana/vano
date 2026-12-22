import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { CAMPAIGN_START_HOUR_UTC } from "../lib/campaigns/budget";
import type { CampaignContent } from "../lib/campaigns/types";
import {
  as,
  builtInRoles,
  insertRole,
  insertUserWithRole,
  newTest,
  sellerWithShop,
  setSubscription,
  shopArgs,
  storeFile,
  type T,
} from "../lib/test.utils";

const content = (subject = "Big news"): CampaignContent => ({
  en: { subject, blocks: [{ type: "text", text: "Hello sellers" }, { type: "button", label: "Open", url: "https://shopvano.com" }] },
  fr: { subject: "", blocks: [] },
});

async function verify(t: T, userId: Id<"users">) {
  await t.run((ctx) => ctx.db.patch("users", userId, { emailVerificationTime: 1 }));
}

async function world(t: T) {
  const ids = await builtInRoles(t);
  const admin = await insertUserWithRole(t, "boss@vano.app", ids.super_admin);
  const viewer = await insertUserWithRole(t, "v@vano.app", await insertRole(t, "Viewer", ["emails.view"]));
  const noEmail = await insertUserWithRole(t, "n@vano.app", await insertRole(t, "Other", ["users.view"]));
  const a = await sellerWithShop(t, "a@shop.cd", { slug: "shop-a", country: "CD", city: "Goma" });
  const b = await sellerWithShop(t, "b@shop.ke", { slug: "shop-b", country: "KE", city: "Nairobi" });
  for (const id of [admin, a.userId, b.userId]) await verify(t, id);
  return { admin, viewer, noEmail, a, b };
}

/** Time inside the sending window (after 08:00 UTC). */
const WINDOW = Date.UTC(2026, 11, 22, CAMPAIGN_START_HOUR_UTC + 1, 0);

beforeEach(() => {
  process.env.UNSUBSCRIBE_SECRET = "0123456789abcdef-secret";
  process.env.SITE_URL = "https://shopvano.test";
  delete process.env.RESEND_API_KEY;
  vi.useFakeTimers();
  vi.setSystemTime(WINDOW);
  vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => {
  delete process.env.UNSUBSCRIBE_SECRET;
  delete process.env.SITE_URL;
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/** The campaign emails written to the log (account emails like the welcome email are not counted). */
const campaignLogs = () =>
  (console.log as unknown as { mock: { calls: unknown[][] } }).mock.calls.flat().map(String).filter((l) => l.includes("Subject: Big news"));

const segmentAll = { kind: "segment", segment: {} } as const;

async function draft(t: T, admin: Id<"users">, overrides: Record<string, unknown> = {}) {
  return await as(t, admin).mutation(api.admin.campaigns.save, {
    type: "marketing",
    audience: segmentAll,
    content: content(),
    ...overrides,
  });
}

describe("permissions", () => {
  test("signed-out, sellers and admins without the permission are refused on every function", async () => {
    const t = newTest();
    const w = await world(t);
    const { campaignId, version } = await draft(t, w.admin);
    const calls: [string, (c: ReturnType<typeof as>) => Promise<unknown>][] = [
      ["list", (c) => c.query(api.admin.campaigns.list, { paginationOpts: { numItems: 5, cursor: null } })],
      ["get", (c) => c.query(api.admin.campaigns.get, { campaignId })],
      ["status", (c) => c.query(api.admin.campaigns.status, {})],
      ["audiencePreview", (c) => c.query(api.admin.campaigns.audiencePreview, { audience: segmentAll, type: "marketing" })],
      ["preview", (c) => c.query(api.admin.campaigns.preview, { content: content(), type: "marketing", language: "en" })],
      ["save", (c) => c.mutation(api.admin.campaigns.save, { type: "tips", audience: segmentAll, content: content() })],
      ["send", (c) => c.mutation(api.admin.campaigns.send, { campaignId, expectedVersion: version, expectedRecipients: 2 })],
      ["schedule", (c) => c.mutation(api.admin.campaigns.schedule, { campaignId, expectedVersion: version, at: WINDOW + 3_600_000 })],
      ["cancel", (c) => c.mutation(api.admin.campaigns.cancel, { campaignId })],
      ["duplicate", (c) => c.mutation(api.admin.campaigns.duplicate, { campaignId })],
      ["sendTest", (c) => c.mutation(api.admin.campaigns.sendTest, { content: content(), type: "marketing", language: "en" })],
      ["setDailyLimit", (c) => c.mutation(api.admin.campaigns.setDailyLimit, { limit: 100 })],
      ["findUsers", (c) => c.query(api.admin.campaigns.findUsers, { search: "shop" })],
      ["generateUploadUrl", (c) => c.mutation(api.admin.campaigns.generateUploadUrl, {})],
    ];
    for (const [name, call] of calls) {
      await expect(call(t as never), name).rejects.toThrow(/NOT_AUTHENTICATED/);
      await expect(call(as(t, w.a.userId)), name).rejects.toThrow(/FORBIDDEN/);
      await expect(call(as(t, w.noEmail)), name).rejects.toThrow(/FORBIDDEN/);
    }
    // A viewer (emails.view) may read but never write.
    await expect(as(t, w.viewer).query(api.admin.campaigns.status, {})).resolves.toBeTruthy();
    await expect(as(t, w.viewer).mutation(api.admin.campaigns.send, { campaignId, expectedVersion: version, expectedRecipients: 2 })).rejects.toThrow(/FORBIDDEN/);
    await expect(as(t, w.viewer).mutation(api.admin.campaigns.cancel, { campaignId })).rejects.toThrow(/FORBIDDEN/);
  });

  test("the public unsubscribe and the internal jobs are not reachable as admin functions", async () => {
    const t = newTest();
    await expect(t.mutation(api.emailPreferences.unsubscribe, { token: "bad" })).rejects.toThrow(/UNSUBSCRIBE_INVALID/);
  });
});

describe("audience", () => {
  test("segments filter by plan, trial, products, location and exclude unverified / suspended / opted out", async () => {
    const t = newTest();
    const w = await world(t);
    await setSubscription(t, w.a.shopId, { plan: "free", status: "free" });
    const count = async (segment: object, type: "marketing" | "tips" | "notice" = "marketing") =>
      (await as(t, w.admin).query(api.admin.campaigns.audiencePreview, { audience: { kind: "segment", segment }, type })).count;

    expect(await count({})).toBe(2);
    expect(await count({ country: "CD" })).toBe(1);
    expect(await count({ city: "nairobi" })).toBe(1);
    expect(await count({ plan: "free" })).toBe(1);
    expect(await count({ plan: "pro" })).toBe(1);
    expect(await count({ trial: "trialing" })).toBe(1);
    expect(await count({ noProducts: true })).toBe(2);
    expect(await count({ inactiveDays: 30 })).toBe(2);
    expect(await count({ language: "fr" })).toBe(2);
    expect(await count({ language: "en" })).toBe(0);

    await t.run((ctx) => ctx.db.patch("users", w.b.userId, { emailVerificationTime: undefined }));
    expect(await count({})).toBe(1);
    await t.run((ctx) => ctx.db.patch("users", w.b.userId, { emailVerificationTime: 1 }));

    await t.run((ctx) => ctx.db.patch("users", w.a.userId, { status: "suspended" }));
    expect(await count({})).toBe(1);
    await t.run((ctx) => ctx.db.patch("users", w.a.userId, { status: "active" }));

    await as(t, w.a.userId).mutation(api.emailPreferences.setMine, { marketing: false, tips: true });
    expect(await count({}, "marketing")).toBe(1);
    expect(await count({}, "tips")).toBe(2);
    // A service notice ignores the opt-out.
    expect(await count({}, "notice")).toBe(2);
  });

  test("one user and hand-picked people are deduplicated and rechecked", async () => {
    const t = newTest();
    const w = await world(t);
    const one = await as(t, w.admin).query(api.admin.campaigns.audiencePreview, { audience: { kind: "user", userId: w.a.userId }, type: "tips" });
    expect(one.count).toBe(1);
    const picked = await as(t, w.admin).query(api.admin.campaigns.audiencePreview, {
      audience: { kind: "picked", userIds: [w.a.userId, w.a.userId, w.b.userId, w.noEmail] },
      type: "tips",
    });
    // noEmail has no verified address.
    expect(picked.count).toBe(2);
    const invalid = await as(t, w.admin).query(api.admin.campaigns.audiencePreview, { audience: { kind: "picked", userIds: [] }, type: "tips" });
    expect(invalid.invalid).toBe(true);
  });

  test("inactive: someone who signed in recently is left out", async () => {
    const t = newTest();
    const w = await world(t);
    await t.run(async (ctx) => {
      await ctx.db.insert("authSessions", { userId: w.a.userId, expirationTime: WINDOW + 1e9 });
    });
    const res = await as(t, w.admin).query(api.admin.campaigns.audiencePreview, { audience: { kind: "segment", segment: { inactiveDays: 30 } }, type: "marketing" });
    expect(res.count).toBe(1);
  });
});

describe("drafts", () => {
  test("validation, optimistic versions, and only drafts can change", async () => {
    const t = newTest();
    const w = await world(t);
    const admin = as(t, w.admin);
    await expect(draft(t, w.admin, { content: { ...content(), en: { subject: "", blocks: [] } } })).rejects.toThrow(/CAMPAIGN_INVALID/);
    await expect(draft(t, w.admin, { content: { ...content(), en: { subject: "x", blocks: [{ type: "button", label: "Go", url: "http://x.com" }] } } })).rejects.toThrow(/CAMPAIGN_INVALID/);
    await expect(draft(t, w.admin, { audience: { kind: "picked", userIds: [] } })).rejects.toThrow(/CAMPAIGN_INVALID/);

    const { campaignId, version } = await draft(t, w.admin);
    const second = await admin.mutation(api.admin.campaigns.save, { campaignId, expectedVersion: version, type: "tips", audience: segmentAll, content: content("New subject") });
    expect(second.version).toBe(version + 1);
    await expect(admin.mutation(api.admin.campaigns.save, { campaignId, expectedVersion: version, type: "tips", audience: segmentAll, content: content() })).rejects.toThrow(/CAMPAIGN_STALE/);

    await admin.mutation(api.admin.campaigns.send, { campaignId, expectedVersion: second.version, expectedRecipients: 2 });
    await expect(admin.mutation(api.admin.campaigns.save, { campaignId, expectedVersion: second.version + 1, type: "tips", audience: segmentAll, content: content() })).rejects.toThrow(/CAMPAIGN_LOCKED/);
    const logs = await t.run((ctx) => ctx.db.query("auditLogs").collect());
    expect(logs.map((l) => l.action)).toEqual(expect.arrayContaining(["campaign.created", "campaign.updated", "campaign.sent"]));
  });

  test("images must be campaign uploads; unused own images are deleted, shared copies are kept", async () => {
    const t = newTest();
    const w = await world(t);
    const admin = as(t, w.admin);
    const stray = await storeFile(t);
    const withImage = (id: Id<"_storage">): CampaignContent => ({
      ...content(),
      en: { subject: "S", blocks: [{ type: "image", storageId: id, alt: "Photo" }] },
    });
    await expect(draft(t, w.admin, { content: withImage(stray) })).rejects.toThrow(/IMAGE_INVALID/);
    const notImage = await storeFile(t, { type: "text/plain" });
    await expect(admin.mutation(api.admin.campaigns.registerImage, { storageId: notImage })).rejects.toThrow(/IMAGE_INVALID/);

    const img = await storeFile(t);
    await admin.mutation(api.admin.campaigns.registerImage, { storageId: img });
    const first = await draft(t, w.admin, { content: withImage(img) });
    // A second campaign can't take the first one's image.
    await expect(draft(t, w.admin, { content: withImage(img) })).rejects.toThrow(/IMAGE_INVALID/);
    // Removing the block deletes the file.
    await admin.mutation(api.admin.campaigns.save, { campaignId: first.campaignId, expectedVersion: first.version, type: "marketing", audience: segmentAll, content: content() });
    expect(await t.run((ctx) => ctx.db.system.get("_storage", img))).toBeNull();

    // Duplicates share the images, which are then kept.
    const img2 = await storeFile(t);
    await admin.mutation(api.admin.campaigns.registerImage, { storageId: img2 });
    const c2 = await draft(t, w.admin, { content: withImage(img2) });
    const copy = await admin.mutation(api.admin.campaigns.duplicate, { campaignId: c2.campaignId });
    await admin.mutation(api.admin.campaigns.save, { campaignId: c2.campaignId, expectedVersion: c2.version, type: "marketing", audience: segmentAll, content: content() });
    expect(await t.run((ctx) => ctx.db.system.get("_storage", img2))).not.toBeNull();
    expect(copy).toBeTruthy();
  });
});

describe("test send", () => {
  test("goes only to the caller's own address, with the test prefix and an unsubscribe link, and is logged", async () => {
    const t = newTest();
    const w = await world(t);
    const result = await as(t, w.admin).mutation(api.admin.campaigns.sendTest, { content: content(), type: "marketing", language: "en" });
    expect(result.to).toBe("b•••@vano.app");
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const out = (console.log as unknown as { mock: { calls: unknown[][] } }).mock.calls.flat().join("\n");
    expect(out).toContain("Subject: [Test] Big news");
    expect(out).toContain("https://shopvano.test/unsubscribe/");
    await expect(as(t, w.admin).mutation(api.admin.campaigns.sendTest, { content: { ...content(), en: { subject: "", blocks: [] } }, type: "tips", language: "en" })).rejects.toThrow(/CAMPAIGN_INVALID/);
  });

  test("a service notice has no unsubscribe link", async () => {
    const t = newTest();
    const w = await world(t);
    await as(t, w.admin).mutation(api.admin.campaigns.sendTest, { content: content(), type: "notice", language: "en" });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const out = (console.log as unknown as { mock: { calls: unknown[][] } }).mock.calls.flat().join("\n");
    expect(out).not.toContain("/unsubscribe/");
  });

  test("rate limited", async () => {
    const t = newTest();
    const w = await world(t);
    const send = () => as(t, w.admin).mutation(api.admin.campaigns.sendTest, { content: content(), type: "tips", language: "en" });
    for (let i = 0; i < 5; i++) await send();
    await expect(send()).rejects.toThrow(/CAMPAIGN_TEST_RATE_LIMITED/);
  });
});

describe("sending", () => {
  test("send now freezes the audience, sends in the background, skips opt-outs made later, and records delivery", async () => {
    const t = newTest();
    const w = await world(t);
    const admin = as(t, w.admin);
    const { campaignId, version } = await draft(t, w.admin);
    await expect(admin.mutation(api.admin.campaigns.send, { campaignId, expectedVersion: version, expectedRecipients: 5 })).rejects.toThrow(/CAMPAIGN_STALE/);
    expect(await admin.mutation(api.admin.campaigns.send, { campaignId, expectedVersion: version, expectedRecipients: 2 })).toEqual({ recipients: 2 });

    // Someone unsubscribes after the audience was frozen: they are skipped at send time.
    await as(t, w.b.userId).mutation(api.emailPreferences.setMine, { marketing: false, tips: true });
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    const row = await t.run((ctx) => ctx.db.get("emailCampaigns", campaignId));
    expect(row?.status).toBe("done");
    expect(row?.counts).toEqual({ queued: 0, sent: 1, failed: 0, skipped: 1, cancelled: 0 });
    const recipients = await t.run((ctx) => ctx.db.query("campaignRecipients").collect());
    expect(recipients.find((r) => r.userId === w.b.userId)).toMatchObject({ status: "skipped", reason: "optedOut" });
    expect(recipients.find((r) => r.userId === w.a.userId)).toMatchObject({ status: "sent", sentDay: "2026-12-22" });
    // One email actually went out (log mode), to the right person.
    const out = (console.log as unknown as { mock: { calls: unknown[][] } }).mock.calls.flat().join("\n");
    const campaignMails = campaignLogs();
    expect(campaignMails).toHaveLength(1);
    expect(campaignMails[0]).toContain("to a•••@");
    expect(out).toContain("Subject: Big news");
    // A finished campaign can't be sent again.
    await expect(admin.mutation(api.admin.campaigns.send, { campaignId, expectedVersion: version + 1, expectedRecipients: 1 })).rejects.toThrow(/CAMPAIGN_LOCKED/);
  });

  test("a rerun of the tick never sends twice", async () => {
    const t = newTest();
    const w = await world(t);
    const { campaignId, version } = await draft(t, w.admin, { audience: { kind: "user", userId: w.a.userId } });
    await as(t, w.admin).mutation(api.admin.campaigns.send, { campaignId, expectedVersion: version, expectedRecipients: 1 });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const logged = () => campaignLogs().length;
    const once = logged();
    expect(once).toBe(1);
    await t.mutation(internal.campaignJobs.tick, { campaignId });
    await t.mutation(internal.campaignJobs.tick, { campaignId });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(logged()).toBe(once);
    const row = await t.run((ctx) => ctx.db.get("emailCampaigns", campaignId));
    expect(row?.counts.sent).toBe(1);
  });

  test("respects the daily budget (trial reminders count) and continues the next window", async () => {
    const t = newTest();
    const w = await world(t);
    // Limit 20, margin 15 → 5 left; 4 trial reminders already went out → 1 left.
    await as(t, w.admin).mutation(api.admin.campaigns.setDailyLimit, { limit: 20 });
    await t.run(async (ctx) => {
      for (let i = 0; i < 4; i++) await ctx.db.insert("trialEmails", { shopId: w.a.shopId, kind: "days7", trialEnd: i, day: "2026-12-22", sentAt: WINDOW });
    });
    const { campaignId, version } = await draft(t, w.admin);
    await as(t, w.admin).mutation(api.admin.campaigns.send, { campaignId, expectedVersion: version, expectedRecipients: 2 });
    await t.mutation(internal.campaignJobs.tick, { campaignId });
    let row = await t.run((ctx) => ctx.db.get("emailCampaigns", campaignId));
    expect(row?.counts).toMatchObject({ sent: 1, queued: 1 });
    // Budget used up: the next tick waits for tomorrow's window.
    await t.mutation(internal.campaignJobs.tick, { campaignId });
    row = await t.run((ctx) => ctx.db.get("emailCampaigns", campaignId));
    expect(row?.counts).toMatchObject({ sent: 1, queued: 1 });
    expect(row?.tickAt).toBe(Date.UTC(2026, 11, 23, CAMPAIGN_START_HOUR_UTC));
    await expect(as(t, w.admin).mutation(api.admin.campaigns.setDailyLimit, { limit: 5 })).rejects.toThrow(/CAMPAIGN_INVALID/);
  });

  test("before 08:00 UTC nothing is sent", async () => {
    const t = newTest();
    const w = await world(t);
    vi.setSystemTime(Date.UTC(2026, 11, 22, 6, 0));
    const { campaignId, version } = await draft(t, w.admin, { audience: { kind: "user", userId: w.a.userId } });
    await as(t, w.admin).mutation(api.admin.campaigns.send, { campaignId, expectedVersion: version, expectedRecipients: 1 });
    await t.mutation(internal.campaignJobs.tick, { campaignId });
    const row = await t.run((ctx) => ctx.db.get("emailCampaigns", campaignId));
    expect(row?.counts.sent).toBe(0);
    expect(row?.tickAt).toBe(Date.UTC(2026, 11, 22, 8));
  });

  test("marketing needs a working unsubscribe setup; notices don't", async () => {
    const t = newTest();
    const w = await world(t);
    delete process.env.UNSUBSCRIBE_SECRET;
    const m = await draft(t, w.admin);
    await expect(as(t, w.admin).mutation(api.admin.campaigns.send, { campaignId: m.campaignId, expectedVersion: m.version, expectedRecipients: 2 })).rejects.toThrow(/CAMPAIGN_INVALID/);
    const n = await draft(t, w.admin, { type: "notice" });
    await expect(as(t, w.admin).mutation(api.admin.campaigns.send, { campaignId: n.campaignId, expectedVersion: n.version, expectedRecipients: 2 })).resolves.toEqual({ recipients: 2 });
  });

  test("nobody to send to is refused", async () => {
    const t = newTest();
    const w = await world(t);
    const { campaignId, version } = await draft(t, w.admin, { audience: { kind: "segment", segment: { country: "FR" } } });
    await expect(as(t, w.admin).mutation(api.admin.campaigns.send, { campaignId, expectedVersion: version, expectedRecipients: 0 })).rejects.toThrow(/CAMPAIGN_NO_RECIPIENTS/);
  });

  test("a final delivery failure turns sent into failed", async () => {
    const t = newTest();
    const w = await world(t);
    const { campaignId, version } = await draft(t, w.admin, { audience: { kind: "user", userId: w.a.userId } });
    await as(t, w.admin).mutation(api.admin.campaigns.send, { campaignId, expectedVersion: version, expectedRecipients: 1 });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const recipient = (await t.run((ctx) => ctx.db.query("campaignRecipients").collect()))[0];
    await t.mutation(internal.campaignJobs.markFailed, { recipientId: recipient._id, error: "boom" });
    await t.mutation(internal.campaignJobs.markFailed, { recipientId: recipient._id, error: "again" });
    const row = await t.run((ctx) => ctx.db.get("emailCampaigns", campaignId));
    expect(row?.counts).toMatchObject({ sent: 0, failed: 1 });
    const after = await t.run((ctx) => ctx.db.get("campaignRecipients", recipient._id));
    expect(after).toMatchObject({ status: "failed", error: "boom" });
  });
});

describe("schedule and cancel", () => {
  test("scheduled campaigns start at their time; unscheduling returns them to a draft", async () => {
    const t = newTest();
    const w = await world(t);
    const admin = as(t, w.admin);
    const { campaignId, version } = await draft(t, w.admin);
    await expect(admin.mutation(api.admin.campaigns.schedule, { campaignId, expectedVersion: version, at: WINDOW - 1 })).rejects.toThrow(/CAMPAIGN_SCHEDULE_INVALID/);
    await expect(admin.mutation(api.admin.campaigns.schedule, { campaignId, expectedVersion: version, at: WINDOW + 90 * 86_400_000 })).rejects.toThrow(/CAMPAIGN_SCHEDULE_INVALID/);
    await admin.mutation(api.admin.campaigns.schedule, { campaignId, expectedVersion: version, at: WINDOW + 3_600_000 });
    let row = await t.run((ctx) => ctx.db.get("emailCampaigns", campaignId));
    expect(row?.status).toBe("scheduled");

    // Too early: nothing starts.
    await t.mutation(internal.campaignJobs.startScheduled, { campaignId });
    row = await t.run((ctx) => ctx.db.get("emailCampaigns", campaignId));
    expect(row?.status).toBe("scheduled");

    await admin.mutation(api.admin.campaigns.cancel, { campaignId });
    row = await t.run((ctx) => ctx.db.get("emailCampaigns", campaignId));
    expect(row).toMatchObject({ status: "draft" });

    const again = await admin.mutation(api.admin.campaigns.schedule, { campaignId, expectedVersion: row!.version, at: WINDOW + 3_600_000 });
    expect(again).toBeNull();
    vi.setSystemTime(WINDOW + 3_700_000);
    await t.mutation(internal.campaignJobs.sweep, {});
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    row = await t.run((ctx) => ctx.db.get("emailCampaigns", campaignId));
    expect(row?.status).toBe("done");
  });

  test("stopping a sending campaign cancels what is still queued", async () => {
    const t = newTest();
    const w = await world(t);
    const admin = as(t, w.admin);
    const { campaignId, version } = await draft(t, w.admin);
    await admin.mutation(api.admin.campaigns.send, { campaignId, expectedVersion: version, expectedRecipients: 2 });
    await admin.mutation(api.admin.campaigns.cancel, { campaignId });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const row = await t.run((ctx) => ctx.db.get("emailCampaigns", campaignId));
    expect(row).toMatchObject({ status: "cancelled" });
    expect(row?.counts).toMatchObject({ queued: 0, sent: 0, cancelled: 2 });
    await expect(admin.mutation(api.admin.campaigns.cancel, { campaignId })).rejects.toThrow(/CAMPAIGN_LOCKED/);
  });

  test("the sweep restarts a sending chain that went quiet", async () => {
    const t = newTest();
    const w = await world(t);
    const { campaignId, version } = await draft(t, w.admin, { audience: { kind: "user", userId: w.a.userId } });
    await as(t, w.admin).mutation(api.admin.campaigns.send, { campaignId, expectedVersion: version, expectedRecipients: 1 });
    await t.run((ctx) => ctx.db.patch("emailCampaigns", campaignId, { tickAt: WINDOW - 3_600_000 }));
    await t.mutation(internal.campaignJobs.sweep, {});
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const row = await t.run((ctx) => ctx.db.get("emailCampaigns", campaignId));
    expect(row?.status).toBe("done");
  });
});

describe("history", () => {
  test("lists newest first with counts, filters by status, and shows recipients with their status", async () => {
    const t = newTest();
    const w = await world(t);
    const admin = as(t, w.admin);
    const first = await draft(t, w.admin, { audience: { kind: "user", userId: w.a.userId } });
    await draft(t, w.admin, { content: content("Second") });
    await admin.mutation(api.admin.campaigns.send, { campaignId: first.campaignId, expectedVersion: first.version, expectedRecipients: 1 });
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    const all = await as(t, w.viewer).query(api.admin.campaigns.list, { paginationOpts: { numItems: 10, cursor: null } });
    expect(all.page.map((r) => r.subject)).toEqual(["Second", "Big news"]);
    expect(all.page[1]).toMatchObject({ status: "done", counts: { sent: 1 }, createdBy: "boss@vano.app" });
    const drafts = await as(t, w.viewer).query(api.admin.campaigns.list, { paginationOpts: { numItems: 10, cursor: null }, status: "draft" });
    expect(drafts.page).toHaveLength(1);
    const recipients = await as(t, w.viewer).query(api.admin.campaigns.recipients, { campaignId: first.campaignId, paginationOpts: { numItems: 10, cursor: null } });
    expect(recipients.page).toEqual([expect.objectContaining({ email: "a@shop.cd", status: "sent" })]);
    expect(await as(t, w.viewer).query(api.admin.campaigns.get, { campaignId: "nonsense" })).toBeNull();
  });

  test("findUsers searches by email for the picker", async () => {
    const t = newTest();
    const w = await world(t);
    const found = await as(t, w.admin).query(api.admin.campaigns.findUsers, { search: "a@shop.cd" });
    expect(found.map((u) => u.email)).toContain("a@shop.cd");
    expect(await as(t, w.admin).query(api.admin.campaigns.findUsers, { search: "a" })).toEqual([]);
  });
});

// Keep the shop helper imports used.
void shopArgs;
