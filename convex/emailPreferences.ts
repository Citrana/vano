import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { accountMutation, accountQuery } from "./lib/access";
import { fail } from "./lib/errors";
import type { OptOutType } from "./lib/campaigns/types";
import { readUnsubscribeToken, unsubscribeSecret } from "./lib/campaigns/token";

/**
 * Seller opt-outs for campaign emails (CLAUDE.md "Campaign emails"). The
 * only writer of `emailPreferences`. A missing row means "receives
 * everything". Account emails (codes, receipts, invites, reminders) are
 * never affected.
 */

const preferencesValidator = v.object({ marketing: v.boolean(), tips: v.boolean() });

async function rowOf(ctx: QueryCtx, userId: Id<"users">): Promise<Doc<"emailPreferences"> | null> {
  return await ctx.db
    .query("emailPreferences")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .unique();
}

async function setPreference(ctx: MutationCtx, userId: Id<"users">, patch: Partial<Record<OptOutType, boolean>>) {
  const row = await rowOf(ctx, userId);
  if (row) await ctx.db.patch("emailPreferences", row._id, { ...patch, updatedAt: Date.now() });
  else await ctx.db.insert("emailPreferences", { userId, marketing: true, tips: true, ...patch, updatedAt: Date.now() });
}

/** The caller's own switches. */
export const mine = accountQuery({
  args: {},
  returns: preferencesValidator,
  handler: async (ctx) => {
    const row = await rowOf(ctx, ctx.user._id);
    return { marketing: row?.marketing ?? true, tips: row?.tips ?? true };
  },
});

export const setMine = accountMutation({
  args: preferencesValidator,
  returns: v.null(),
  handler: async (ctx, args) => {
    await setPreference(ctx, ctx.user._id, args);
    return null;
  },
});

/**
 * The unsubscribe page's button (no login: the signed link is the proof).
 * Returns what was switched off, never anything about the account.
 */
export const unsubscribe = mutation({
  args: { token: v.string() },
  returns: v.union(v.literal("marketing"), v.literal("tips")),
  handler: async (ctx, { token }) => {
    const secret = unsubscribeSecret();
    if (secret === null || token.length > 300) fail("UNSUBSCRIBE_INVALID");
    const parsed = await readUnsubscribeToken(token, secret);
    if (parsed === null) fail("UNSUBSCRIBE_INVALID");
    const user = await ctx.db.get("users", parsed.userId as Id<"users">);
    if (user === null) fail("UNSUBSCRIBE_INVALID");
    await setPreference(ctx, user._id, { [parsed.type]: false });
    return parsed.type;
  },
});
