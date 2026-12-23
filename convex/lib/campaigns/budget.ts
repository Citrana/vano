import type { QueryCtx } from "../../_generated/server";
import { utcDay } from "../days";
import { readSettings } from "../settings";
import { TRIAL_EMAILS_PER_DAY } from "../trialEmails";

/**
 * The campaign daily budget (CLAUDE.md "Campaign emails"). Resend's limit
 * is shared with account emails, so campaigns only get what is left:
 * limit − margin for codes / welcome emails − trial reminders already
 * sent today − campaign emails already sent today. Campaigns also start
 * only after `CAMPAIGN_START_HOUR_UTC`, once the 06:00 trial reminders have
 * been planned (they are spaced a minute apart, about 70 minutes).
 */
export const ACCOUNT_EMAIL_MARGIN = 15;
export const CAMPAIGN_START_HOUR_UTC = 8;
/** Emails per scheduler tick, a minute apart. */
export const BATCH_SIZE = 5;
export const TICK_SPACING_MS = 60_000;

export function startsAfterTrialWindow(now: number): boolean {
  return new Date(now).getUTCHours() >= CAMPAIGN_START_HOUR_UTC;
}

/** Pure: what is left today. */
export function campaignBudget(limit: number, trialSent: number, campaignSent: number): number {
  return Math.max(0, limit - ACCOUNT_EMAIL_MARGIN - trialSent - campaignSent);
}

export async function budgetLeft(ctx: QueryCtx, now: number): Promise<number> {
  const day = utcDay(now);
  const { emailDailyLimit } = await readSettings(ctx);
  const trial = await ctx.db
    .query("trialEmails")
    .withIndex("by_day", (q) => q.eq("day", day))
    .take(TRIAL_EMAILS_PER_DAY + 1);
  const campaign = await ctx.db
    .query("campaignRecipients")
    .withIndex("by_sentDay", (q) => q.eq("sentDay", day))
    .take(emailDailyLimit + 1);
  return campaignBudget(emailDailyLimit, trial.length, campaign.length);
}

/** Days a campaign of `recipients` needs at a daily budget (for the form). */
export function daysNeeded(recipients: number, perDay: number): number | null {
  return perDay <= 0 ? null : Math.max(1, Math.ceil(recipients / perDay));
}
