import { v } from "convex/values";
import { internal } from "./_generated/api";
import { query } from "./_generated/server";
import { accountMutation, accountQuery } from "./lib/access";
import { SUPPORT_GRANT_MS } from "./lib/assisted";
import { maskEmail } from "./emails/address";
import { sendWelcomeEmail } from "./emails/welcome";
import { normalizeEmail } from "./lib/credentials";
import { fail } from "./lib/errors";
import { urlOf } from "./lib/images";
import { notify } from "./lib/notify";
import { requireOwnShop, sellerMutation, sellerQuery, findShopByOwner } from "./lib/seller";
import { deleteShopNow } from "./lib/shopDelete";
import { logShopActivity } from "./lib/shopActivity";
import { startTrial } from "./lib/subscriptions";
import { inviteStateAt, isInviteToken } from "./lib/team";
import { sha256Hex } from "./verification/codes";
import type { Doc } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";

/**
 * Assisted shops, the owner's side (CLAUDE.md "Assisted shops"): "Let Shopvano
 * help me" on a live shop, accepting or declining a shop Shopvano set up under
 * the account, and claiming one set up for a new seller.
 */

/** Tells the admin who created the shop what its owner did. */
export async function tellCreator(
  ctx: MutationCtx,
  shop: Doc<"shops">,
  outcome: "claimed" | "accepted" | "declined" | "expired",
): Promise<void> {
  if (!shop.assistedBy) return;
  await notify(ctx, {
    data: { type: "assistedShop.answered", shopName: shop.name, outcome },
    to: { userId: shop.assistedBy },
    dedupeKey: `assistedShop.answered:${shop._id}:${outcome}`,
  });
}

// --- "Let Shopvano help me" -------------------------------------------------

/** Whether support may edit this shop now, and until when (any team member who can see settings). */
export const supportStatus = sellerQuery({
  permission: "ownShop.view",
  args: {},
  returns: v.object({ until: v.union(v.number(), v.null()), isOwner: v.boolean() }),
  handler: async (ctx) => {
    const shop = await requireOwnShop(ctx);
    return { until: shop.supportUntil ?? null, isOwner: ctx.shopAccess?.isOwner === true };
  },
});

/** Turns support access on for 7 days (again = 7 more days from now). Owner only. */
export const enableSupport = sellerMutation({
  permission: "ownShop.manage",
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    if (!ctx.shopAccess?.isOwner) fail("FORBIDDEN");
    const shop = await requireOwnShop(ctx);
    const until = Date.now() + SUPPORT_GRANT_MS;
    await ctx.db.patch("shops", shop._id, { supportUntil: until });
    await ctx.scheduler.runAt(until, internal.assistedJobs.endGrant, { shopId: shop._id, supportUntil: until });
    await logShopActivity(ctx, shop, { actor: ctx.user, kind: "support.enabled", targetLabel: shop.name });
    return until;
  },
});

/** Takes support access away at once. Owner only. */
export const disableSupport = sellerMutation({
  permission: "ownShop.manage",
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    if (!ctx.shopAccess?.isOwner) fail("FORBIDDEN");
    const shop = await requireOwnShop(ctx);
    if (shop.supportUntil === undefined) return null;
    await ctx.db.patch("shops", shop._id, { supportUntil: undefined });
    await logShopActivity(ctx, shop, { actor: ctx.user, kind: "support.disabled", targetLabel: shop.name });
    return null;
  },
});

// --- A shop Shopvano set up under an existing account ------------------------

/** The shop offered to the caller, or null. */
export const offer = accountQuery({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      shopName: v.string(),
      slug: v.string(),
      logoUrl: v.union(v.string(), v.null()),
      expiresAt: v.union(v.number(), v.null()),
    }),
  ),
  handler: async (ctx) => {
    const shop = await findShopByOwner(ctx, ctx.user._id);
    if (!shop || shop.assistedState !== "pendingAcceptance") return null;
    return {
      shopName: shop.name,
      slug: shop.slug,
      logoUrl: await urlOf(ctx, shop.logoId),
      expiresAt: shop.offerExpiresAt ?? null,
    };
  },
});

async function pendingOffer(ctx: QueryCtx & { user: Doc<"users"> }): Promise<Doc<"shops">> {
  const shop = await ctx.db
    .query("shops")
    .withIndex("by_ownerId", (q) => q.eq("ownerId", ctx.user._id))
    .unique();
  if (!shop || shop.assistedState !== "pendingAcceptance") fail("NOT_FOUND");
  return shop;
}

/** Makes the offered shop the caller's: its trial starts now, the shop goes live. */
export const acceptOffer = accountMutation({
  args: {},
  returns: v.id("shops"),
  handler: async (ctx) => {
    const offered = await pendingOffer(ctx);
    await ctx.db.patch("shops", offered._id, { assistedState: undefined, offerExpiresAt: undefined });
    const shop = (await ctx.db.get("shops", offered._id))!;
    await ctx.db.patch("users", ctx.user._id, { activeShopId: shop._id });
    await startTrial(ctx, shop);
    await sendWelcomeEmail(ctx, ctx.user, shop, { trial: true });
    await logShopActivity(ctx, shop, { actor: ctx.user, kind: "shop.offerAccepted", targetLabel: shop.name });
    await tellCreator(ctx, shop, "accepted");
    return shop._id;
  },
});

/** Declines the offered shop: it is deleted. */
export const declineOffer = accountMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const shop = await pendingOffer(ctx);
    await tellCreator(ctx, shop, "declined");
    await deleteShopNow(ctx, shop);
    return null;
  },
});

// --- A shop Shopvano set up for someone with no account ----------------------

async function claimByToken(ctx: QueryCtx, token: string) {
  if (!isInviteToken(token)) return null;
  const tokenHash = await sha256Hex(token);
  return await ctx.db
    .query("shopClaims")
    .withIndex("by_tokenHash", (q) => q.eq("tokenHash", tokenHash))
    .unique();
}

/**
 * What the claim page shows for a link. Public (the person has no account
 * yet), so only the shop name and a masked address are returned; the page
 * compares `expiresAt` with its clock (queries don't read it).
 */
export const claimPreview = query({
  args: { token: v.string() },
  returns: v.union(
    v.object({ state: v.literal("invalid") }),
    v.object({
      state: v.union(v.literal("pending"), v.literal("used"), v.literal("revoked"), v.literal("claimed")),
      shopName: v.string(),
      logoUrl: v.union(v.string(), v.null()),
      maskedEmail: v.string(),
      expiresAt: v.number(),
    }),
  ),
  handler: async (ctx, { token }) => {
    const claim = await claimByToken(ctx, token);
    const shop = claim ? await ctx.db.get("shops", claim.shopId) : null;
    if (!claim || !shop) return { state: "invalid" as const };
    return {
      state: claim.status === "pending" && shop.assistedState !== "unclaimed" ? ("claimed" as const) : claim.status,
      shopName: shop.name,
      logoUrl: await urlOf(ctx, shop.logoId),
      maskedEmail: maskEmail(claim.email),
      expiresAt: claim.expiresAt,
    };
  },
});

/**
 * Takes the shop of a claim link: the caller must be signed in with the
 * address the link was sent to (the sign-up code proved it) and must not own
 * a shop. The shop moves from the placeholder account to the caller, its
 * trial starts now, support access ends.
 */
export const claimShop = accountMutation({
  args: { token: v.string() },
  returns: v.id("shops"),
  handler: async (ctx, { token }) => {
    const now = Date.now();
    const claim = await claimByToken(ctx, token);
    const shop = claim ? await ctx.db.get("shops", claim.shopId) : null;
    if (!claim || !shop || shop.assistedState !== "unclaimed") fail("CLAIM_INVALID");
    const state = inviteStateAt({ status: claim.status === "used" ? "accepted" : claim.status, expiresAt: claim.expiresAt }, now);
    if (state === "used") fail("CLAIM_USED");
    if (state === "revoked") fail("CLAIM_REVOKED");
    if (state === "expired") fail("CLAIM_EXPIRED");
    if (normalizeEmail(ctx.user.email) !== claim.email) fail("CLAIM_EMAIL_MISMATCH");
    if (await findShopByOwner(ctx, ctx.user._id)) fail("SHOP_EXISTS");

    await ctx.db.patch("shops", shop._id, { ownerId: ctx.user._id, assistedState: undefined, supportUntil: undefined });
    await ctx.db.patch("shopClaims", claim._id, { status: "used", claimedBy: ctx.user._id, claimedAt: now, endedAt: now });
    await ctx.db.delete("users", claim.placeholderId);
    await ctx.db.patch("users", ctx.user._id, { activeShopId: shop._id });
    const claimed = (await ctx.db.get("shops", shop._id))!;
    await startTrial(ctx, claimed, now);
    await sendWelcomeEmail(ctx, ctx.user, claimed, { trial: true });
    await logShopActivity(ctx, claimed, { actor: ctx.user, kind: "shop.claimed", targetLabel: claimed.name });
    await tellCreator(ctx, claimed, "claimed");
    return claimed._id;
  },
});
