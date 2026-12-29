import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";
import { logAdminAction } from "./lib/audit";
import { requireCan } from "./lib/entitlements";
import { fail } from "./lib/errors";
import { lookRow } from "./lib/looks/store";
import { notify } from "./lib/notify";
import { requireOwnShop, sellerMutation } from "./lib/seller";
import { logShopActivity } from "./lib/shopActivity";
import { canChooseTemplate } from "./lib/templates/availability";
import { readSettings } from "./lib/settings";
import { FREE_TEMPLATE, TEMPLATE_NAMES, templateIdValidator } from "./lib/templates/registry";
import { needsTemplateReview } from "./lib/templates/requests";
import { liveTemplate, pendingTemplateRequest, revertTemplate, templateReview } from "./lib/templates/requestStore";

/**
 * Seller side of template switch requests (CLAUDE.md "Shop templates"):
 * ask, cancel, and undo an approved switch for a few days. The live shop
 * only changes when an admin approves (`admin/templateRequests`). Only the
 * owner and Managers (`ownShop.manage`).
 */

const PERMISSION = "ownShop.manage" as const;

/** Asks to switch the live template. One pending request per shop. */
export const submit = sellerMutation({
  permission: PERMISSION,
  args: { template: templateIdValidator },
  returns: v.id("templateRequests"),
  handler: async (ctx, { template }) => {
    const shop = await requireOwnShop(ctx);
    const live = liveTemplate(await lookRow(ctx, shop._id));
    if (template === live) fail("TEMPLATE_REQUEST_SAME");
    if (!canChooseTemplate((await readSettings(ctx)).disabledTemplates, live, template)) fail("TEMPLATE_UNAVAILABLE");
    // Instant switches go through the editor's publish.
    if (!needsTemplateReview(await templateReview(ctx, shop), live, template)) fail("TEMPLATE_REVIEW_NOT_NEEDED");
    if (template !== FREE_TEMPLATE) await requireCan(ctx, shop, { kind: "feature", feature: "allTemplates" });
    if (await pendingTemplateRequest(ctx, shop._id)) fail("TEMPLATE_REQUEST_PENDING");

    const requestId = await ctx.db.insert("templateRequests", {
      shopId: shop._id,
      requesterId: ctx.user._id,
      fromTemplate: live,
      toTemplate: template,
      status: "pending",
      shopName: shop.name,
      searchText: `${shop.name} ${shop.slug}`,
    });
    await notify(ctx, {
      data: { type: "templateRequest.submitted", requestId, shopName: shop.name, template },
      to: { permission: "templateRequests.view" },
      dedupeKey: `tr.submitted:${requestId}`,
      exclude: [shop.ownerId, ctx.user._id],
    });
    await logShopActivity(ctx, shop, {
      actor: ctx.user,
      kind: "template.requested",
      targetId: requestId,
      targetLabel: TEMPLATE_NAMES[template],
    });
    await logAdminAction(ctx, {
      actor: ctx.user,
      action: "templateRequest.created",
      targetType: "shop",
      targetId: shop._id,
      targetLabel: shop.name,
      details: { requestId, from: live, to: template },
    });
    return requestId;
  },
});

/** Withdraws the shop's pending request. Another shop's is NOT_FOUND. */
export const cancel = sellerMutation({
  permission: PERMISSION,
  args: { requestId: v.id("templateRequests") },
  returns: v.null(),
  handler: async (ctx, { requestId }) => {
    const shop = await requireOwnShop(ctx);
    const request = await ctx.db.get("templateRequests", requestId);
    if (!request || request.shopId !== shop._id) fail("NOT_FOUND");
    if (request.status !== "pending") fail("REQUEST_NOT_PENDING");
    await ctx.db.patch("templateRequests", requestId, { status: "cancelled", decidedAt: Date.now() });
    await logShopActivity(ctx, shop, {
      actor: ctx.user,
      kind: "template.requestCancelled",
      targetId: requestId,
      targetLabel: TEMPLATE_NAMES[request.toTemplate],
    });
    await logAdminAction(ctx, {
      actor: ctx.user,
      action: "templateRequest.cancelled",
      targetType: "shop",
      targetId: shop._id,
      targetLabel: shop.name,
      details: { requestId, to: request.toTemplate },
    });
    return null;
  },
});

/**
 * Goes back to the template from before an approved switch, at once (it was
 * live before): within the window and while the approved one is still live.
 */
export const revert = sellerMutation({
  permission: PERMISSION,
  args: { requestId: v.id("templateRequests") },
  returns: v.null(),
  handler: async (ctx, { requestId }) => {
    const shop = await requireOwnShop(ctx);
    const request = await ctx.db.get("templateRequests", requestId);
    if (!request || request.shopId !== shop._id) fail("NOT_FOUND");
    const now = Date.now();
    const row = await lookRow(ctx, shop._id);
    const open = request.status === "approved" && request.revertUntil !== undefined && request.revertUntil > now;
    if (!row || !open || liveTemplate(row) !== request.toTemplate) fail("TEMPLATE_REVERT_UNAVAILABLE");
    await revertTemplate(ctx, row, request, now);
    await ctx.db.patch("templateRequests", requestId, { revertUntil: undefined, revertedAt: now });
    await logShopActivity(ctx, shop, {
      actor: ctx.user,
      kind: "template.reverted",
      targetId: requestId,
      targetLabel: TEMPLATE_NAMES[request.fromTemplate],
    });
    await logAdminAction(ctx, {
      actor: ctx.user,
      action: "templateRequest.reverted",
      targetType: "shop",
      targetId: shop._id,
      targetLabel: shop.name,
      details: { requestId, from: request.toTemplate, to: request.fromTemplate },
    });
    return null;
  },
});

/** Closes a revert window (scheduled at approval; idempotent). */
export const endRevert = internalMutation({
  args: { requestId: v.id("templateRequests") },
  returns: v.null(),
  handler: async (ctx, { requestId }) => {
    const request = await ctx.db.get("templateRequests", requestId);
    if (request?.revertUntil === undefined) return null;
    if (request.revertUntil > Date.now()) {
      await ctx.scheduler.runAt(request.revertUntil, internal.templateRequests.endRevert, { requestId });
      return null;
    }
    await ctx.db.patch("templateRequests", requestId, { revertUntil: undefined });
    return null;
  },
});
