import { v } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import { adminMutation, adminQuery } from "../lib/access";
import { CLAIM_TTL_MS, OFFER_TTL_MS, supportAllowed } from "../lib/assisted";
import { newClaimToken, prepareAssistedShop } from "../lib/assistedShops";
import { logAdminAction } from "../lib/audit";
import { errorCodeOf, fail, type ErrorCode } from "../lib/errors";
import { notify } from "../lib/notify";
import { rateLimiter } from "../lib/rateLimits";
import { assignSellerRoleIfMissing } from "../lib/accounts";
import { onShopCreated } from "../lib/platformStats";
import { claimImages } from "../lib/seller";
import { assertNotOwnShop } from "../lib/guards";
import { startTrial } from "../lib/subscriptions";
import { shopInput } from "../shops";
import { sendClaimEmail, sendShopOfferEmail } from "../emails/assisted";
import { urlOf } from "../lib/images";

/**
 * Admin side of assisted shops (CLAUDE.md "Assisted shops"): create a shop
 * for a seller, renew / revoke its claim link, enter / leave support
 * mode. All need `shops.support` and never touch a shop the admin owns or
 * belongs to.
 */
const PERMISSION = "shops.support" as const;

const createArgs = {
  ...shopInput.fields,
  /** The seller's email: the claim link or the offer goes there. */
  ownerEmail: v.string(),
  /** The seller's name, for the placeholder account (optional). */
  ownerName: v.optional(v.string()),
};

/**
 * Dry run of `create`: the error the creation would give, or how it would
 * go, without writing anything. The dialog shows it before the admin
 * confirms (limits, existing account, link taken…).
 */
export const preview = adminQuery({
  permission: PERMISSION,
  args: createArgs,
  returns: v.union(
    v.object({ ok: v.literal(true), mode: v.union(v.literal("new"), v.literal("existing")) }),
    v.object({ ok: v.literal(false), code: v.string() }),
  ),
  handler: async (ctx, { ownerName: _ownerName, ...args }) => {
    try {
      const prepared = await prepareAssistedShop(ctx, ctx.user, args);
      return { ok: true as const, mode: prepared.owner.mode };
    } catch (error) {
      const code: ErrorCode | null = errorCodeOf(error);
      if (code === null) throw error;
      return { ok: false as const, code };
    }
  },
});

/**
 * Creates the shop. New email: a placeholder account owns it, the admin
 * manages it and a one-time claim link (7 days) is emailed; the token is
 * returned once. Existing account: the shop is a hidden draft under it,
 * the owner is asked (notification + email) and the admin edits it
 * meanwhile. Returns `token` only for a new email.
 */
export const create = adminMutation({
  permission: PERMISSION,
  args: createArgs,
  returns: v.object({
    shopId: v.id("shops"),
    mode: v.union(v.literal("new"), v.literal("existing")),
    token: v.union(v.string(), v.null()),
    emailSent: v.boolean(),
  }),
  handler: async (ctx, { ownerName, ...args }) => {
    const { ok } = await rateLimiter.limit(ctx, "assistedShop", { key: ctx.user._id });
    if (!ok) fail("ASSISTED_RATE_LIMITED");
    const now = Date.now();
    const { email, input, owner } = await prepareAssistedShop(ctx, ctx.user, args);

    let ownerId: Doc<"users">["_id"];
    if (owner.mode === "new") {
      ownerId = await ctx.db.insert("users", {
        email,
        name: ownerName?.trim() || undefined,
        language: input.language,
        unclaimed: true,
      });
      await assignSellerRoleIfMissing(ctx, ownerId);
    } else {
      ownerId = owner.owner._id;
    }
    const shopId = await ctx.db.insert("shops", {
      ...input,
      ownerId,
      firstTemplateOpen: true,
      assistedState: owner.mode === "new" ? "unclaimed" : "pendingAcceptance",
      assistedBy: ctx.user._id,
      offerExpiresAt: owner.mode === "existing" ? now + OFFER_TTL_MS : undefined,
    });
    const shop = (await ctx.db.get("shops", shopId))!;
    if (input.logoId) await claimImages(ctx, shop, [input.logoId]);
    await onShopCreated(ctx, shop);
    await startTrial(ctx, shop, now);

    let token: string | null = null;
    let emailSent: boolean;
    if (owner.mode === "new") {
      const fresh = await newClaimToken();
      token = fresh.token;
      await ctx.db.insert("shopClaims", {
        shopId,
        placeholderId: ownerId,
        email,
        tokenHash: fresh.tokenHash,
        language: input.language,
        createdBy: ctx.user._id,
        expiresAt: now + CLAIM_TTL_MS,
        status: "pending",
      });
      emailSent = await sendClaimEmail(ctx, { to: email, language: input.language, shop, token });
    } else {
      await notify(ctx, {
        data: { type: "assistedShop.offered", shopName: shop.name },
        to: { userId: ownerId },
        dedupeKey: `assistedShop.offered:${shopId}`,
      });
      emailSent = await sendShopOfferEmail(ctx, {
        to: email,
        language: owner.owner.language ?? input.language,
        shop,
      });
    }
    await logAdminAction(ctx, {
      actor: ctx.user,
      action: "assistedShop.create",
      targetType: "shop",
      targetId: shopId,
      targetLabel: `${shop.name} (/${shop.slug})`,
      details: { mode: owner.mode, owner: email },
    });
    return { shopId, mode: owner.mode, token, emailSent };
  },
});

/** What the admin drawer shows about an assisted / supported shop. */
export const status = adminQuery({
  permission: PERMISSION,
  args: { shopId: v.id("shops") },
  returns: v.union(
    v.null(),
    v.object({
      assistedState: v.union(v.literal("unclaimed"), v.literal("pendingAcceptance"), v.null()),
      /** "Let Shopvano help me" runs until (ms), or null. */
      supportUntil: v.union(v.number(), v.null()),
      offerExpiresAt: v.union(v.number(), v.null()),
      /** Support may edit the shop right now (queries read no clock: the stored grant counts). */
      canSupport: v.boolean(),
      /** The admin is in this shop's support mode. */
      inSupport: v.boolean(),
      /** The newest claim link of an unclaimed shop. */
      claim: v.union(
        v.null(),
        v.object({
          status: v.union(v.literal("pending"), v.literal("used"), v.literal("revoked")),
          expiresAt: v.number(),
          email: v.string(),
        }),
      ),
    }),
  ),
  handler: async (ctx, { shopId }) => {
    const shop = await ctx.db.get("shops", shopId);
    if (!shop) return null;
    const claims = await ctx.db
      .query("shopClaims")
      .withIndex("by_shopId_and_status", (q) => q.eq("shopId", shopId))
      .take(20);
    const latest = claims.sort((a, b) => b._creationTime - a._creationTime)[0];
    return {
      assistedState: shop.assistedState ?? null,
      supportUntil: shop.supportUntil ?? null,
      offerExpiresAt: shop.offerExpiresAt ?? null,
      canSupport: supportAllowed(shop),
      inSupport: ctx.user.supportShopId === shop._id,
      claim: latest ? { status: latest.status, expiresAt: latest.expiresAt, email: latest.email } : null,
    };
  },
});

/** A new claim link (and a fresh 7 days) for an unclaimed shop; the old link stops working. */
export const renewClaim = adminMutation({
  permission: PERMISSION,
  args: { shopId: v.id("shops") },
  returns: v.object({ token: v.string(), emailSent: v.boolean() }),
  handler: async (ctx, { shopId }) => {
    const shop = await ctx.db.get("shops", shopId);
    if (!shop || shop.assistedState !== "unclaimed") fail("NOT_FOUND");
    await assertNotOwnShop(ctx, ctx.access, shop);
    const { ok } = await rateLimiter.limit(ctx, "assistedShop", { key: ctx.user._id });
    if (!ok) fail("ASSISTED_RATE_LIMITED");
    const claims = await ctx.db
      .query("shopClaims")
      .withIndex("by_shopId_and_status", (q) => q.eq("shopId", shopId))
      .take(20);
    const previous = claims.sort((x, y) => y._creationTime - x._creationTime)[0] ?? null;
    const placeholder = await ctx.db.get("users", shop.ownerId);
    const to = previous?.email ?? placeholder?.email;
    if (!to) fail("NOT_FOUND");
    const language = previous?.language ?? shop.language;
    const { token, tokenHash } = await newClaimToken();
    const now = Date.now();
    // A fresh link: whoever started with the old one has no hold on this one.
    const fresh = {
      tokenHash,
      status: "pending" as const,
      expiresAt: now + CLAIM_TTL_MS,
      endedAt: undefined,
      claimedBy: undefined,
      claimedAt: undefined,
    };
    if (previous) await ctx.db.patch("shopClaims", previous._id, fresh);
    else {
      await ctx.db.insert("shopClaims", {
        ...fresh,
        shopId,
        placeholderId: shop.ownerId,
        email: to,
        language,
        createdBy: ctx.user._id,
      });
    }
    const emailSent = await sendClaimEmail(ctx, { to, language, shop, token });
    await logAdminAction(ctx, {
      actor: ctx.user,
      action: "assistedShop.claimRenewed",
      targetType: "shop",
      targetId: shopId,
      targetLabel: `${shop.name} (/${shop.slug})`,
    });
    return { token, emailSent };
  },
});

/** Stops the claim link; the admin keeps managing the shop. */
export const revokeClaim = adminMutation({
  permission: PERMISSION,
  args: { shopId: v.id("shops") },
  returns: v.null(),
  handler: async (ctx, { shopId }) => {
    const shop = await ctx.db.get("shops", shopId);
    if (!shop || shop.assistedState !== "unclaimed") fail("NOT_FOUND");
    await assertNotOwnShop(ctx, ctx.access, shop);
    const claim = await ctx.db
      .query("shopClaims")
      .withIndex("by_shopId_and_status", (q) => q.eq("shopId", shopId).eq("status", "pending"))
      .first();
    if (!claim) fail("NOT_FOUND");
    await ctx.db.patch("shopClaims", claim._id, { status: "revoked", endedAt: Date.now() });
    await logAdminAction(ctx, {
      actor: ctx.user,
      action: "assistedShop.claimRevoked",
      targetType: "shop",
      targetId: shopId,
      targetLabel: `${shop.name} (/${shop.slug})`,
    });
    return null;
  },
});

/**
 * Support mode: the admin's seller screens switch to this shop (see
 * `supportAccessFor`). Only while the shop lets support in; never a shop the
 * admin owns or belongs to. No session, password or login is involved: the
 * admin stays themselves.
 */
export const enterSupport = adminMutation({
  permission: PERMISSION,
  args: { shopId: v.id("shops") },
  returns: v.null(),
  handler: async (ctx, { shopId }) => {
    const shop = await ctx.db.get("shops", shopId);
    if (!shop) fail("NOT_FOUND");
    await assertNotOwnShop(ctx, ctx.access, shop);
    if (!supportAllowed(shop, Date.now())) fail("SUPPORT_NOT_ALLOWED");
    await ctx.db.patch("users", ctx.user._id, { supportShopId: shopId });
    await logAdminAction(ctx, {
      actor: ctx.user,
      action: "support.enter",
      targetType: "shop",
      targetId: shopId,
      targetLabel: `${shop.name} (/${shop.slug})`,
    });
    return null;
  },
});

/** Leaves support mode (also fine when the shop no longer allows it). */
export const exitSupport = adminMutation({
  permission: PERMISSION,
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const shopId = ctx.user.supportShopId;
    if (!shopId) return null;
    const shop = await ctx.db.get("shops", shopId);
    await ctx.db.patch("users", ctx.user._id, { supportShopId: undefined });
    await logAdminAction(ctx, {
      actor: ctx.user,
      action: "support.exit",
      targetType: "shop",
      targetId: shopId,
      targetLabel: shop ? `${shop.name} (/${shop.slug})` : shopId,
    });
    return null;
  },
});

/** The shop the admin is helping now (for the banner), with its logo; null when none. */
export const current = adminQuery({
  permission: PERMISSION,
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      shopId: v.id("shops"),
      name: v.string(),
      logoUrl: v.union(v.string(), v.null()),
      /** False when the shop stopped letting support in (the banner offers Exit only). */
      allowed: v.boolean(),
    }),
  ),
  handler: async (ctx) => {
    const shopId = ctx.user.supportShopId;
    const shop = shopId ? await ctx.db.get("shops", shopId) : null;
    if (!shop) return null;
    return { shopId: shop._id, name: shop.name, logoUrl: await urlOf(ctx, shop.logoId), allowed: supportAllowed(shop) };
  },
});
