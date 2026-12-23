import { paginationOptsValidator, paginationResultValidator } from "convex/server";
import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { maskEmail } from "../emails/address";
import { emailMode } from "../emails/registry";
import { sendEmail } from "../emails/send";
import { startCampaign } from "../campaignJobs";
import { adminMutation, adminQuery } from "../lib/access";
import { logAdminAction } from "../lib/audit";
import { languageValidator } from "../lib/catalog";
import { resolveAudience } from "../lib/campaigns/audience";
import { ACCOUNT_EMAIL_MARGIN, budgetLeft, daysNeeded } from "../lib/campaigns/budget";
import { EMPTY_COUNTS, moveCount } from "../lib/campaigns/counts";
import { buildCampaignEmail, canSendOptOutEmails } from "../lib/campaigns/render";
import { CAMPAIGN_MAX_RECIPIENTS, PICKED_MAX, contentProblem, imageIdsOf, scheduleProblem, segmentProblem } from "../lib/campaigns/rules";
import {
  campaignAudienceValidator,
  campaignStatusValidator,
  campaignTypeValidator,
  contentValidator,
  isOptOutType,
  recipientStatusValidator,
  skipReasonValidator,
  type CampaignAudience,
} from "../lib/campaigns/types";
import { normalizeEmail } from "../lib/credentials";
import { fail } from "../lib/errors";
import { imageProblem } from "../lib/images";
import { sortOrderValidator } from "../lib/listOrder";
import { rateLimiter } from "../lib/rateLimits";
import { DAILY_EMAIL_LIMIT_MAX, readSettings, settingsDoc } from "../lib/settings";

/**
 * Admin "Send email" (CLAUDE.md "Campaign emails"). Reads need
 * `emails.view`, every write `emails.send`. The audience, the budget and
 * the email itself come from the same code as the sending job, so the
 * preview, the test and the real send always match.
 */

const countsValidator = v.object({
  queued: v.number(),
  sent: v.number(),
  failed: v.number(),
  skipped: v.number(),
  cancelled: v.number(),
});

const campaignRow = v.object({
  _id: v.id("emailCampaigns"),
  createdAt: v.number(),
  subject: v.string(),
  type: campaignTypeValidator,
  status: campaignStatusValidator,
  audienceKind: v.union(v.literal("user"), v.literal("picked"), v.literal("segment")),
  counts: countsValidator,
  scheduledFor: v.union(v.number(), v.null()),
  createdBy: v.string(),
});

async function emailOf(ctx: { db: QueryCtx["db"] }, id: Id<"users">): Promise<string> {
  return (await ctx.db.get("users", id))?.email ?? "";
}

export const list = adminQuery({
  permission: "emails.view",
  args: {
    paginationOpts: paginationOptsValidator,
    status: v.optional(campaignStatusValidator),
    order: v.optional(sortOrderValidator),
  },
  returns: paginationResultValidator(campaignRow),
  handler: async (ctx, { paginationOpts, status, order = "desc" }) => {
    const base = status
      ? ctx.db.query("emailCampaigns").withIndex("by_status", (q) => q.eq("status", status))
      : ctx.db.query("emailCampaigns");
    const result = await base.order(order).paginate(paginationOpts);
    const page = await Promise.all(
      result.page.map(async (c) => ({
        _id: c._id,
        createdAt: c._creationTime,
        subject: c.content.en.subject,
        type: c.type,
        status: c.status,
        audienceKind: c.audience.kind,
        counts: c.counts,
        scheduledFor: c.scheduledFor ?? null,
        createdBy: await emailOf(ctx, c.createdBy),
      })),
    );
    return { ...result, page };
  },
});

const imageUrlsValidator = v.array(v.object({ storageId: v.id("_storage"), url: v.union(v.string(), v.null()) }));

/** One campaign for the editor and the drawer; null for an unknown or mistyped id. */
export const get = adminQuery({
  permission: "emails.view",
  args: { campaignId: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      _id: v.id("emailCampaigns"),
      type: campaignTypeValidator,
      status: campaignStatusValidator,
      audience: campaignAudienceValidator,
      content: contentValidator,
      scheduledFor: v.union(v.number(), v.null()),
      startedAt: v.union(v.number(), v.null()),
      finishedAt: v.union(v.number(), v.null()),
      version: v.number(),
      counts: countsValidator,
      createdBy: v.string(),
      images: imageUrlsValidator,
      audienceUsers: v.array(v.object({ _id: v.id("users"), email: v.string() })),
    }),
  ),
  handler: async (ctx, args) => {
    const id = ctx.db.normalizeId("emailCampaigns", args.campaignId);
    const c = id ? await ctx.db.get("emailCampaigns", id) : null;
    if (!c) return null;
    const images = await Promise.all(
      imageIdsOf(c.content).map(async (storageId) => ({ storageId, url: await ctx.storage.getUrl(storageId) })),
    );
    const audienceIds = c.audience.kind === "user" ? [c.audience.userId] : c.audience.kind === "picked" ? c.audience.userIds : [];
    const audienceUsers = await Promise.all(audienceIds.map(async (id) => ({ _id: id, email: await emailOf(ctx, id) })));
    return {
      audienceUsers,
      _id: c._id,
      type: c.type,
      status: c.status,
      audience: c.audience,
      content: c.content,
      scheduledFor: c.scheduledFor ?? null,
      startedAt: c.startedAt ?? null,
      finishedAt: c.finishedAt ?? null,
      version: c.version,
      counts: c.counts,
      createdBy: await emailOf(ctx, c.createdBy),
      images,
    };
  },
});

export const recipients = adminQuery({
  permission: "emails.view",
  args: {
    campaignId: v.id("emailCampaigns"),
    paginationOpts: paginationOptsValidator,
    status: v.optional(recipientStatusValidator),
  },
  returns: paginationResultValidator(
    v.object({
      _id: v.id("campaignRecipients"),
      email: v.string(),
      status: recipientStatusValidator,
      reason: v.union(skipReasonValidator, v.null()),
      error: v.union(v.string(), v.null()),
      sentAt: v.union(v.number(), v.null()),
    }),
  ),
  handler: async (ctx, { campaignId, paginationOpts, status }) => {
    const query = ctx.db
      .query("campaignRecipients")
      .withIndex("by_campaignId_and_status", (q) => (status ? q.eq("campaignId", campaignId).eq("status", status) : q.eq("campaignId", campaignId)));
    const result = await query.paginate(paginationOpts);
    return {
      ...result,
      page: result.page.map((r) => ({
        _id: r._id,
        email: r.email,
        status: r.status,
        reason: r.reason ?? null,
        error: r.error ?? null,
        sentAt: r.sentAt ?? null,
      })),
    };
  },
});

/** Sending conditions shown on the page: provider, limit, today's budget. */
export const status = adminQuery({
  permission: "emails.view",
  args: {},
  returns: v.object({
    provider: v.union(v.literal("log"), v.literal("resend")),
    dailyLimit: v.number(),
    margin: v.number(),
    budgetToday: v.number(),
    canSendOptOut: v.boolean(),
  }),
  handler: async (ctx) => {
    const now = Date.now();
    const settings = await readSettings(ctx);
    return {
      provider: emailMode().provider,
      dailyLimit: settings.emailDailyLimit,
      margin: ACCOUNT_EMAIL_MARGIN,
      budgetToday: await budgetLeft(ctx, now),
      canSendOptOut: canSendOptOutEmails(),
    };
  },
});

function checkedAudience(audience: CampaignAudience): void {
  if (audience.kind === "picked") {
    if (audience.userIds.length === 0 || audience.userIds.length > PICKED_MAX) fail("CAMPAIGN_INVALID");
  }
  if (audience.kind === "segment" && segmentProblem(audience.segment)) fail("CAMPAIGN_INVALID");
}

/** How many people would get it now, with a small sample (the form's live count). */
export const audiencePreview = adminQuery({
  permission: "emails.view",
  args: { audience: campaignAudienceValidator, type: campaignTypeValidator },
  returns: v.object({
    count: v.number(),
    sample: v.array(v.string()),
    truncated: v.boolean(),
    days: v.union(v.number(), v.null()),
    invalid: v.boolean(),
  }),
  handler: async (ctx, { audience, type }) => {
    const invalid =
      (audience.kind === "picked" && (audience.userIds.length === 0 || audience.userIds.length > PICKED_MAX)) ||
      (audience.kind === "segment" && segmentProblem(audience.segment));
    if (invalid) return { count: 0, sample: [], truncated: false, days: null, invalid: true };
    const now = Date.now();
    const { recipients, truncated } = await resolveAudience(ctx, audience, type, now);
    const settings = await readSettings(ctx);
    const perDay = Math.max(0, settings.emailDailyLimit - ACCOUNT_EMAIL_MARGIN);
    return {
      count: recipients.length,
      sample: recipients.slice(0, 10).map((r) => r.email),
      truncated,
      days: daysNeeded(recipients.length, perDay),
      invalid: false,
    };
  },
});

/** Finds accounts by email for the audience picker (a campaign sender needs no `users.view`). */
export const findUsers = adminQuery({
  permission: "emails.send",
  args: { search: v.string() },
  returns: v.array(v.object({ _id: v.id("users"), email: v.string() })),
  handler: async (ctx, { search }) => {
    const text = search.trim();
    if (text.length < 2 || text.length > 100) return [];
    const users = await ctx.db
      .query("users")
      .withSearchIndex("search_email", (q) => q.search("email", text))
      .take(8);
    return users.flatMap((u) => (u.email && u.unclaimed !== true ? [{ _id: u._id, email: u.email }] : []));
  },
});

/** The email as one recipient would get it (preview pane). */
export const preview = adminQuery({
  permission: "emails.view",
  args: { content: contentValidator, type: campaignTypeValidator, language: languageValidator },
  returns: v.object({ subject: v.string(), html: v.string(), language: languageValidator }),
  handler: async (ctx, { content, type, language }) => {
    const email = await buildCampaignEmail(ctx, { content, type, language });
    return { subject: email.subject, html: email.html, language: email.language };
  },
});

// ---------------------------------------------------------------- writes

/** Image upload for the message editor: a one-time URL, then `registerImage`. */
export const generateUploadUrl = adminMutation({
  permission: "emails.send",
  args: {},
  returns: v.string(),
  handler: async (ctx) => await ctx.storage.generateUploadUrl(),
});

export const registerImage = adminMutation({
  permission: "emails.send",
  args: { storageId: v.id("_storage") },
  returns: v.string(),
  handler: async (ctx, { storageId }) => {
    const meta = await ctx.db.system.get("_storage", storageId);
    if (imageProblem(meta) !== null) {
      if (meta) await ctx.storage.delete(storageId);
      fail("IMAGE_INVALID");
    }
    const existing = await ctx.db
      .query("campaignImages")
      .withIndex("by_storageId", (q) => q.eq("storageId", storageId))
      .unique();
    if (!existing) await ctx.db.insert("campaignImages", { storageId, uploadedBy: ctx.user._id });
    const url = await ctx.storage.getUrl(storageId);
    if (url === null) fail("IMAGE_INVALID");
    return url;
  },
});

/** Every image must be one an admin uploaded for campaigns, and not another campaign's. */
async function claimCampaignImages(ctx: MutationCtx, campaignId: Id<"emailCampaigns">, ids: readonly Id<"_storage">[]) {
  for (const storageId of ids) {
    const row = await ctx.db
      .query("campaignImages")
      .withIndex("by_storageId", (q) => q.eq("storageId", storageId))
      .unique();
    if (!row || (row.campaignId !== undefined && row.campaignId !== campaignId)) fail("IMAGE_INVALID");
    if (row.campaignId === undefined && row.uploadedBy !== undefined) await ctx.db.patch("campaignImages", row._id, { campaignId });
  }
}

/** Deletes the campaign's own images that its content no longer uses (shared ones are kept). */
async function dropUnusedImages(ctx: MutationCtx, campaignId: Id<"emailCampaigns">, keep: readonly Id<"_storage">[]) {
  const kept = new Set<string>(keep);
  const rows = await ctx.db
    .query("campaignImages")
    .withIndex("by_campaignId", (q) => q.eq("campaignId", campaignId))
    .take(100);
  for (const row of rows) {
    if (kept.has(row.storageId)) continue;
    await ctx.db.delete("campaignImages", row._id);
    if (await ctx.db.system.get("_storage", row.storageId)) await ctx.storage.delete(row.storageId);
  }
}

const saveArgs = {
  campaignId: v.optional(v.id("emailCampaigns")),
  expectedVersion: v.optional(v.number()),
  type: campaignTypeValidator,
  audience: campaignAudienceValidator,
  content: contentValidator,
};

/** Creates a draft or saves an existing one. Only drafts can change. */
export const save = adminMutation({
  permission: "emails.send",
  args: saveArgs,
  returns: v.object({ campaignId: v.id("emailCampaigns"), version: v.number() }),
  handler: async (ctx, args) => {
    if (contentProblem(args.content) !== null) fail("CAMPAIGN_INVALID");
    checkedAudience(args.audience);

    if (args.campaignId === undefined) {
      const id = await ctx.db.insert("emailCampaigns", {
        createdBy: ctx.user._id,
        type: args.type,
        status: "draft",
        audience: args.audience,
        content: args.content,
        version: 1,
        counts: EMPTY_COUNTS,
      });
      await claimCampaignImages(ctx, id, imageIdsOf(args.content));
      await logAdminAction(ctx, {
        actor: ctx.user,
        action: "campaign.created",
        targetType: "campaign",
        targetId: id,
        targetLabel: args.content.en.subject.slice(0, 80),
        details: { type: args.type, audience: args.audience.kind },
      });
      return { campaignId: id, version: 1 };
    }

    const campaign = await ctx.db.get("emailCampaigns", args.campaignId);
    if (!campaign) fail("NOT_FOUND");
    if (campaign.status !== "draft") fail("CAMPAIGN_LOCKED");
    if (args.expectedVersion !== campaign.version) fail("CAMPAIGN_STALE");
    const ids = imageIdsOf(args.content);
    await claimCampaignImages(ctx, campaign._id, ids);
    await ctx.db.patch("emailCampaigns", campaign._id, {
      type: args.type,
      audience: args.audience,
      content: args.content,
      version: campaign.version + 1,
    });
    await dropUnusedImages(ctx, campaign._id, ids);
    await logAdminAction(ctx, {
      actor: ctx.user,
      action: "campaign.updated",
      targetType: "campaign",
      targetId: campaign._id,
      targetLabel: args.content.en.subject.slice(0, 80),
    });
    return { campaignId: campaign._id, version: campaign.version + 1 };
  },
});

/** A copy as a new draft (the copy shares the images, which are then kept). */
export const duplicate = adminMutation({
  permission: "emails.send",
  args: { campaignId: v.id("emailCampaigns") },
  returns: v.id("emailCampaigns"),
  handler: async (ctx, { campaignId }) => {
    const source = await ctx.db.get("emailCampaigns", campaignId);
    if (!source) fail("NOT_FOUND");
    const id = await ctx.db.insert("emailCampaigns", {
      createdBy: ctx.user._id,
      type: source.type,
      status: "draft",
      audience: source.audience,
      content: source.content,
      version: 1,
      counts: EMPTY_COUNTS,
    });
    // Shared from now on: no campaign deletes them.
    for (const storageId of imageIdsOf(source.content)) {
      const row = await ctx.db
        .query("campaignImages")
        .withIndex("by_storageId", (q) => q.eq("storageId", storageId))
        .unique();
      if (row && row.campaignId !== undefined) await ctx.db.patch("campaignImages", row._id, { campaignId: undefined });
    }
    await logAdminAction(ctx, {
      actor: ctx.user,
      action: "campaign.created",
      targetType: "campaign",
      targetId: id,
      targetLabel: source.content.en.subject.slice(0, 80),
      details: { type: source.type, audience: source.audience.kind, copyOf: campaignId },
    });
    return id;
  },
});

/** "Send test to me": always the caller's own address, with the first English / French content. */
export const sendTest = adminMutation({
  permission: "emails.send",
  args: { content: contentValidator, type: campaignTypeValidator, language: languageValidator },
  returns: v.object({ to: v.string(), provider: v.union(v.literal("log"), v.literal("resend")) }),
  handler: async (ctx, { content, type, language }) => {
    const to = normalizeEmail(ctx.user.email);
    if (to === null) fail("EMAIL_MISSING");
    if (contentProblem(content) !== null) fail("CAMPAIGN_INVALID");
    const { ok } = await rateLimiter.limit(ctx, "campaignTest", { key: ctx.user._id });
    if (!ok) fail("CAMPAIGN_TEST_RATE_LIMITED");
    const email = await buildCampaignEmail(ctx, { content, type, language, userId: ctx.user._id, test: true });
    await sendEmail(ctx, { to, subject: email.subject, html: email.html, text: email.text });
    await logAdminAction(ctx, {
      actor: ctx.user,
      action: "campaign.testSent",
      targetType: "campaign",
      targetId: "test",
      targetLabel: content.en.subject.slice(0, 80),
      details: { type, language: email.language },
    });
    return { to: maskEmail(to), provider: emailMode().provider };
  },
});

async function draftOf(ctx: MutationCtx, campaignId: Id<"emailCampaigns">, expectedVersion: number): Promise<Doc<"emailCampaigns">> {
  const campaign = await ctx.db.get("emailCampaigns", campaignId);
  if (!campaign) fail("NOT_FOUND");
  if (campaign.status !== "draft") fail("CAMPAIGN_LOCKED");
  if (campaign.version !== expectedVersion) fail("CAMPAIGN_STALE");
  if (contentProblem(campaign.content) !== null) fail("CAMPAIGN_INVALID");
  return campaign;
}

/** Send now. `expectedRecipients` is the count the admin confirmed. */
export const send = adminMutation({
  permission: "emails.send",
  args: { campaignId: v.id("emailCampaigns"), expectedVersion: v.number(), expectedRecipients: v.number() },
  returns: v.object({ recipients: v.number() }),
  handler: async (ctx, { campaignId, expectedVersion, expectedRecipients }) => {
    const campaign = await draftOf(ctx, campaignId, expectedVersion);
    const recipients = await startCampaign(ctx, campaign, expectedRecipients);
    await logAdminAction(ctx, {
      actor: ctx.user,
      action: "campaign.sent",
      targetType: "campaign",
      targetId: campaign._id,
      targetLabel: campaign.content.en.subject.slice(0, 80),
      details: { type: campaign.type, recipients },
    });
    return { recipients };
  },
});

export const schedule = adminMutation({
  permission: "emails.send",
  args: { campaignId: v.id("emailCampaigns"), expectedVersion: v.number(), at: v.number() },
  returns: v.null(),
  handler: async (ctx, { campaignId, expectedVersion, at }) => {
    const campaign = await draftOf(ctx, campaignId, expectedVersion);
    const now = Date.now();
    if (!Number.isFinite(at) || scheduleProblem(at, now)) fail("CAMPAIGN_SCHEDULE_INVALID");
    if (isOptOutType(campaign.type) && !canSendOptOutEmails()) fail("CAMPAIGN_INVALID");
    await ctx.db.patch("emailCampaigns", campaign._id, { status: "scheduled", scheduledFor: at, version: campaign.version + 1 });
    await ctx.scheduler.runAt(at, internal.campaignJobs.startScheduled, { campaignId: campaign._id });
    await logAdminAction(ctx, {
      actor: ctx.user,
      action: "campaign.scheduled",
      targetType: "campaign",
      targetId: campaign._id,
      targetLabel: campaign.content.en.subject.slice(0, 80),
      details: { at },
    });
    return null;
  },
});

/** Stops a campaign: a scheduled one goes back to a draft; a sending one stops, its queued emails are cancelled. */
export const cancel = adminMutation({
  permission: "emails.send",
  args: { campaignId: v.id("emailCampaigns") },
  returns: v.null(),
  handler: async (ctx, { campaignId }) => {
    const campaign = await ctx.db.get("emailCampaigns", campaignId);
    if (!campaign) fail("NOT_FOUND");
    if (campaign.status === "scheduled") {
      await ctx.db.patch("emailCampaigns", campaignId, { status: "draft", scheduledFor: undefined, version: campaign.version + 1 });
    } else if (campaign.status === "sending") {
      let counts = campaign.counts;
      const queued = await ctx.db
        .query("campaignRecipients")
        .withIndex("by_campaignId_and_status", (q) => q.eq("campaignId", campaignId).eq("status", "queued"))
        .take(CAMPAIGN_MAX_RECIPIENTS + 1);
      for (const r of queued) {
        await ctx.db.patch("campaignRecipients", r._id, { status: "cancelled" });
        counts = moveCount(counts, "queued", "cancelled");
      }
      await ctx.db.patch("emailCampaigns", campaignId, {
        status: "cancelled",
        finishedAt: Date.now(),
        tickAt: undefined,
        counts,
        version: campaign.version + 1,
      });
    } else {
      fail("CAMPAIGN_LOCKED");
    }
    await logAdminAction(ctx, {
      actor: ctx.user,
      action: "campaign.cancelled",
      targetType: "campaign",
      targetId: campaignId,
      targetLabel: campaign.content.en.subject.slice(0, 80),
    });
    return null;
  },
});

/** Resend's daily limit (campaigns use what account emails leave). */
export const setDailyLimit = adminMutation({
  permission: "emails.send",
  args: { limit: v.number() },
  returns: v.null(),
  handler: async (ctx, { limit }) => {
    if (!Number.isInteger(limit) || limit < ACCOUNT_EMAIL_MARGIN || limit > DAILY_EMAIL_LIMIT_MAX) fail("CAMPAIGN_INVALID");
    const doc = await settingsDoc(ctx);
    if (doc) await ctx.db.patch("platformSettings", doc._id, { emailDailyLimit: limit });
    else await ctx.db.insert("platformSettings", { signupEnabled: true, emailDailyLimit: limit });
    await logAdminAction(ctx, {
      actor: ctx.user,
      action: "settings.update",
      targetType: "settings",
      targetId: "platform",
      targetLabel: "Email daily limit",
      details: { emailDailyLimit: limit },
    });
    return null;
  },
});
