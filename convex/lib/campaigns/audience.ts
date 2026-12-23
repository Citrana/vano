import type { Doc, Id } from "../../_generated/dataModel";
import type { QueryCtx } from "../../_generated/server";
import type { Language } from "../catalog";
import { normalizeEmail } from "../credentials";
import { DAY_MS } from "../plans";
import { CAMPAIGN_MAX_RECIPIENTS, PICKED_MAX } from "./rules";
import type { CampaignAudience, CampaignType, Segment, SkipReason } from "./types";
import { isOptOutType } from "./types";

/**
 * Who a campaign goes to (CLAUDE.md "Campaign emails"). One resolver, used
 * by the form's count / sample and by the send start, so what the admin
 * sees is what is sent. Account emails never use it.
 */

export type Recipient = { userId: Id<"users">; email: string; language: Language };
export type Resolved = { recipients: Recipient[]; truncated: boolean };

/** Shops read per resolution; keeps the query inside Convex limits (small platform). */
const SHOP_SCAN_MAX = 1500;

/** Why a user can't get this campaign right now, or null. */
export async function skipReasonFor(
  ctx: QueryCtx,
  user: Doc<"users"> | null,
  type: CampaignType,
): Promise<SkipReason | null> {
  if (user === null || user.unclaimed === true) return "noEmail";
  if (normalizeEmail(user.email) === null || user.emailVerificationTime === undefined) return "noEmail";
  if (user.status === "suspended") return "suspended";
  if (isOptOutType(type)) {
    const prefs = await ctx.db
      .query("emailPreferences")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .unique();
    if (prefs && prefs[type] === false) return "optedOut";
  }
  return null;
}

async function languageOf(ctx: QueryCtx, user: Doc<"users">, shop: Doc<"shops"> | null): Promise<Language> {
  if (user.language) return user.language;
  if (shop) return shop.language;
  const own = await ctx.db
    .query("shops")
    .withIndex("by_ownerId", (q) => q.eq("ownerId", user._id))
    .unique();
  return own?.language ?? "en";
}

async function toRecipient(
  ctx: QueryCtx,
  user: Doc<"users"> | null,
  type: CampaignType,
  shop: Doc<"shops"> | null,
): Promise<Recipient | null> {
  if (user === null || (await skipReasonFor(ctx, user, type)) !== null) return null;
  return { userId: user._id, email: normalizeEmail(user.email)!, language: await languageOf(ctx, user, shop) };
}

/** The plan a shop effectively has (an expired plan counts as free). */
function effectivePlan(sub: Doc<"subscriptions"> | null): Doc<"subscriptions">["plan"] {
  if (sub === null || sub.status === "free" || sub.status === "expired") return "free";
  return sub.plan;
}

function trialStatus(sub: Doc<"subscriptions"> | null): "trialing" | "ended" | "never" {
  if (sub?.status === "trialing") return "trialing";
  return sub?.trialEndedAt !== undefined ? "ended" : "never";
}

async function lastSignIn(ctx: QueryCtx, userId: Id<"users">): Promise<number> {
  const latest = await ctx.db
    .query("authSessions")
    .withIndex("userId", (q) => q.eq("userId", userId))
    .order("desc")
    .first();
  return latest?._creationTime ?? 0;
}

async function shopMatches(ctx: QueryCtx, shop: Doc<"shops">, owner: Doc<"users">, segment: Segment, now: number) {
  if (shop.status === "suspended" || shop.assistedState === "unclaimed" || shop.assistedState === "pendingAcceptance") return false;
  if (segment.country !== undefined && shop.country !== segment.country) return false;
  if (segment.city !== undefined && shop.city.trim().toLowerCase() !== segment.city.trim().toLowerCase()) return false;
  if (segment.language !== undefined && shop.language !== segment.language) return false;
  if (segment.plan !== undefined || segment.trial !== undefined) {
    const sub = await ctx.db
      .query("subscriptions")
      .withIndex("by_shopId", (q) => q.eq("shopId", shop._id))
      .unique();
    if (segment.plan !== undefined && effectivePlan(sub) !== segment.plan) return false;
    if (segment.trial !== undefined && trialStatus(sub) !== segment.trial) return false;
  }
  if (segment.noProducts === true) {
    const product = await ctx.db
      .query("products")
      .withIndex("by_shopId", (q) => q.eq("shopId", shop._id))
      .first();
    if (product !== null) return false;
  }
  if (segment.inactiveDays !== undefined) {
    if ((await lastSignIn(ctx, owner._id)) > now - segment.inactiveDays * DAY_MS) return false;
  }
  return true;
}

export async function resolveAudience(
  ctx: QueryCtx,
  audience: CampaignAudience,
  type: CampaignType,
  now: number,
): Promise<Resolved> {
  const seen = new Set<Id<"users">>();
  const recipients: Recipient[] = [];
  const add = (r: Recipient | null) => {
    if (r && !seen.has(r.userId)) {
      seen.add(r.userId);
      recipients.push(r);
    }
  };

  if (audience.kind === "user") {
    add(await toRecipient(ctx, await ctx.db.get("users", audience.userId), type, null));
    return { recipients, truncated: false };
  }
  if (audience.kind === "picked") {
    for (const id of audience.userIds.slice(0, PICKED_MAX)) {
      add(await toRecipient(ctx, await ctx.db.get("users", id), type, null));
    }
    return { recipients, truncated: false };
  }

  const shops = await ctx.db.query("shops").take(SHOP_SCAN_MAX + 1);
  for (const shop of shops.slice(0, SHOP_SCAN_MAX)) {
    if (recipients.length >= CAMPAIGN_MAX_RECIPIENTS) return { recipients, truncated: true };
    const owner = await ctx.db.get("users", shop.ownerId);
    if (owner === null || !(await shopMatches(ctx, shop, owner, audience.segment, now))) continue;
    add(await toRecipient(ctx, owner, type, shop));
  }
  return { recipients, truncated: shops.length > SHOP_SCAN_MAX };
}
