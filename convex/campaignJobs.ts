import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { internalMutation, type MutationCtx } from "./_generated/server";
import { sendEmail } from "./emails/send";
import { BATCH_SIZE, CAMPAIGN_START_HOUR_UTC, TICK_SPACING_MS, budgetLeft, startsAfterTrialWindow } from "./lib/campaigns/budget";
import { moveCount, nextWindowStart } from "./lib/campaigns/counts";
import { resolveAudience, skipReasonFor } from "./lib/campaigns/audience";
import { buildCampaignEmail, canSendOptOutEmails, imageUrlsOf } from "./lib/campaigns/render";
import { isOptOutType } from "./lib/campaigns/types";
import { utcDay } from "./lib/days";
import { fail } from "./lib/errors";

/**
 * Sending admin campaigns in the background (CLAUDE.md "Campaign emails").
 *
 * `startCampaign` freezes the audience into `campaignRecipients` and starts
 * a chain of `tick`s. Each tick re-checks the campaign and every recipient
 * (suspended, opted out, unverified), hands at most `BATCH_SIZE` emails to
 * `sendEmail` and records them in the same transaction, so a rerun never
 * sends twice. Ticks wait for the daily budget (`budget.ts`) and the
 * 08:00 UTC window. The hourly `sweep` starts due scheduled campaigns and
 * restarts a chain that went quiet.
 */

/** Freezes the audience and begins sending. Throws `CAMPAIGN_NO_RECIPIENTS` when nobody would get it, `CAMPAIGN_STALE` when the count differs from `expected`. */
export async function startCampaign(ctx: MutationCtx, campaign: Doc<"emailCampaigns">, expected?: number): Promise<number> {
  if (isOptOutType(campaign.type) && !canSendOptOutEmails()) fail("CAMPAIGN_INVALID", "UNSUBSCRIBE_SECRET and SITE_URL are required");
  const now = Date.now();
  const { recipients } = await resolveAudience(ctx, campaign.audience, campaign.type, now);
  if (recipients.length === 0) fail("CAMPAIGN_NO_RECIPIENTS");
  // The admin confirmed a count; if the audience changed since, they must look again.
  if (expected !== undefined && expected !== recipients.length) fail("CAMPAIGN_STALE");
  for (const r of recipients) {
    await ctx.db.insert("campaignRecipients", { campaignId: campaign._id, ...r, status: "queued" });
  }
  await ctx.db.patch("emailCampaigns", campaign._id, {
    status: "sending",
    scheduledFor: undefined,
    startedAt: now,
    tickAt: now,
    counts: { queued: recipients.length, sent: 0, failed: 0, skipped: 0, cancelled: 0 },
    version: campaign.version + 1,
  });
  await ctx.scheduler.runAfter(0, internal.campaignJobs.tick, { campaignId: campaign._id });
  return recipients.length;
}

export const tick = internalMutation({
  args: { campaignId: v.id("emailCampaigns") },
  returns: v.null(),
  handler: async (ctx, { campaignId }) => {
    const campaign = await ctx.db.get("emailCampaigns", campaignId);
    if (!campaign || campaign.status !== "sending") return null;
    const now = Date.now();
    const later = async (at: number) => {
      await ctx.db.patch("emailCampaigns", campaignId, { tickAt: at });
      await ctx.scheduler.runAfter(Math.max(0, at - now), internal.campaignJobs.tick, { campaignId });
    };

    if (!startsAfterTrialWindow(now)) {
      await later(nextWindowStart(now, CAMPAIGN_START_HOUR_UTC, false));
      return null;
    }
    const budget = await budgetLeft(ctx, now);
    if (budget <= 0) {
      await later(nextWindowStart(now, CAMPAIGN_START_HOUR_UTC, true));
      return null;
    }
    if (isOptOutType(campaign.type) && !canSendOptOutEmails()) {
      await later(now + 60 * 60_000);
      return null;
    }

    const batch = await ctx.db
      .query("campaignRecipients")
      .withIndex("by_campaignId_and_status", (q) => q.eq("campaignId", campaignId).eq("status", "queued"))
      .take(Math.min(BATCH_SIZE, budget));
    let counts = campaign.counts;
    const imageUrls = await imageUrlsOf(ctx, campaign.content);
    for (const recipient of batch) {
      const user = await ctx.db.get("users", recipient.userId);
      const reason = await skipReasonFor(ctx, user, campaign.type);
      if (reason !== null) {
        await ctx.db.patch("campaignRecipients", recipient._id, { status: "skipped", reason });
        counts = moveCount(counts, "queued", "skipped");
        continue;
      }
      const email = await buildCampaignEmail(ctx, {
        content: campaign.content,
        type: campaign.type,
        language: recipient.language,
        userId: recipient.userId,
        imageUrls,
      });
      await sendEmail(ctx, {
        to: recipient.email,
        subject: email.subject,
        html: email.html,
        text: email.text,
        campaignRecipientId: recipient._id,
      });
      await ctx.db.patch("campaignRecipients", recipient._id, { status: "sent", sentDay: utcDay(now), sentAt: now });
      counts = moveCount(counts, "queued", "sent");
    }

    const more = await ctx.db
      .query("campaignRecipients")
      .withIndex("by_campaignId_and_status", (q) => q.eq("campaignId", campaignId).eq("status", "queued"))
      .first();
    if (more === null) {
      await ctx.db.patch("emailCampaigns", campaignId, { counts, status: "done", finishedAt: now, tickAt: undefined });
    } else {
      await ctx.db.patch("emailCampaigns", campaignId, { counts, tickAt: now + TICK_SPACING_MS });
      await ctx.scheduler.runAfter(TICK_SPACING_MS, internal.campaignJobs.tick, { campaignId });
    }
    return null;
  },
});

/** Delivery gave up after its retries (called by `emails.send.deliver`): `sent` becomes `failed`. */
export const markFailed = internalMutation({
  args: { recipientId: v.id("campaignRecipients"), error: v.string() },
  returns: v.null(),
  handler: async (ctx, { recipientId, error }) => {
    const recipient = await ctx.db.get("campaignRecipients", recipientId);
    if (!recipient || recipient.status !== "sent") return null;
    await ctx.db.patch("campaignRecipients", recipientId, { status: "failed", error });
    const campaign = await ctx.db.get("emailCampaigns", recipient.campaignId);
    if (campaign) {
      await ctx.db.patch("emailCampaigns", campaign._id, { counts: moveCount(campaign.counts, "sent", "failed") });
    }
    return null;
  },
});

/** A scheduled campaign's time has come. A campaign nobody can receive any more just ends. */
export const startScheduled = internalMutation({
  args: { campaignId: v.id("emailCampaigns") },
  returns: v.null(),
  handler: async (ctx, { campaignId }) => {
    const campaign = await ctx.db.get("emailCampaigns", campaignId);
    if (!campaign || campaign.status !== "scheduled") return null;
    if ((campaign.scheduledFor ?? 0) > Date.now()) return null;
    try {
      await startCampaign(ctx, campaign);
    } catch {
      await ctx.db.patch("emailCampaigns", campaignId, {
        status: "cancelled",
        finishedAt: Date.now(),
        version: campaign.version + 1,
      });
    }
    return null;
  },
});

/** Hourly safety net: due scheduled campaigns start; a sending chain with no tick for 10 minutes restarts. */
export const sweep = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const now = Date.now();
    const due = await ctx.db
      .query("emailCampaigns")
      .withIndex("by_status_and_scheduledFor", (q) => q.eq("status", "scheduled").lte("scheduledFor", now))
      .take(20);
    for (const c of due) await ctx.scheduler.runAfter(0, internal.campaignJobs.startScheduled, { campaignId: c._id });

    const sending = await ctx.db
      .query("emailCampaigns")
      .withIndex("by_status", (q) => q.eq("status", "sending"))
      .take(20);
    for (const c of sending) {
      if ((c.tickAt ?? 0) < now - 10 * 60_000) {
        await ctx.scheduler.runAfter(0, internal.campaignJobs.tick, { campaignId: c._id });
      }
    }
    return null;
  },
});

