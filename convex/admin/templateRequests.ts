import { shopCategoriesInUse } from "../lib/shopCategories";
import { paginationOptsValidator, paginationResultValidator } from "convex/server";
import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { sendTemplateDecisionEmail } from "../emails/templateEmails";
import { adminMutation, adminQuery, hasPermission, type Access } from "../lib/access";
import { logAdminAction } from "../lib/audit";
import { changeStatusValidator, DECISION_REASON_MAX, DECISION_REASON_MIN, reasonProblem } from "../lib/changeRequests";
import { getEntitlements, hasFeature, requireCan, visibleProductIds } from "../lib/entitlements";
import { fail } from "../lib/errors";
import { assertNotOwnShop } from "../lib/guards";
import { sortOrderValidator } from "../lib/listOrder";
import { FREE_LOOK } from "../lib/looks/presets";
import { lookRow, resolveWithUrl, shownFor } from "../lib/looks/store";
import { notify } from "../lib/notify";
import { belongsToShop } from "../lib/shopAccess";
import { logShopActivity } from "../lib/shopActivity";
import { FREE_TEMPLATE, TEMPLATE_NAMES, templateIdValidator, withTemplate } from "../lib/templates/registry";
import { TEMPLATE_REVERT_DAYS } from "../lib/templates/requests";
import { applyTemplate, closeReverts, liveTemplate } from "../lib/templates/requestStore";
import { DAY_MS } from "../lib/plans";

/**
 * Admin review queue for template switches (CLAUDE.md "Shop templates").
 * Viewing needs `templateRequests.view`; deciding needs
 * `templateRequests.decide`. On a shop you own or belong to it also needs
 * `templateRequests.decideOwn` (super admins).
 */

/** Products drawn in the review's preview. */
const PREVIEW_PRODUCTS = 8;

const row = v.object({
  _id: v.id("templateRequests"),
  _creationTime: v.number(),
  shopId: v.id("shops"),
  shopName: v.string(),
  fromTemplate: templateIdValidator,
  toTemplate: templateIdValidator,
  status: changeStatusValidator,
  decidedAt: v.union(v.number(), v.null()),
});

function toRow(request: Doc<"templateRequests">) {
  return {
    _id: request._id,
    _creationTime: request._creationTime,
    shopId: request.shopId,
    shopName: request.shopName,
    fromTemplate: request.fromTemplate,
    toTemplate: request.toTemplate,
    status: request.status,
    decidedAt: request.decidedAt ?? null,
  };
}

/** Newest first (`order: "asc"` for oldest). Filters: status, created in [`from`, `to`); search: shop name or link. */
export const list = adminQuery({
  permission: "templateRequests.view",
  args: {
    paginationOpts: paginationOptsValidator,
    status: v.optional(changeStatusValidator),
    search: v.optional(v.string()),
    from: v.optional(v.number()),
    to: v.optional(v.number()),
    order: v.optional(sortOrderValidator),
  },
  returns: paginationResultValidator(row),
  handler: async (ctx, { paginationOpts, status, search, from, to, order }) => {
    const text = search?.trim();
    if (text) {
      const result = await ctx.db
        .query("templateRequests")
        .withSearchIndex("search_text", (q) => {
          const s = q.search("searchText", text);
          return status ? s.eq("status", status) : s;
        })
        .filter((q) =>
          q.and(
            from === undefined ? true : q.gte(q.field("_creationTime"), from),
            to === undefined ? true : q.lt(q.field("_creationTime"), to),
          ),
        )
        .paginate(paginationOpts);
      return { ...result, page: result.page.map(toRow) };
    }
    const lo = from ?? 0;
    const hi = to ?? Number.MAX_SAFE_INTEGER;
    const base = ctx.db.query("templateRequests");
    const query = status
      ? base.withIndex("by_status", (q) => q.eq("status", status).gte("_creationTime", lo).lt("_creationTime", hi))
      : base.withIndex("by_creation_time", (q) => q.gte("_creationTime", lo).lt("_creationTime", hi));
    const result = await query.order(order ?? "desc").paginate(paginationOpts);
    return { ...result, page: result.page.map(toRow) };
  },
});

/** What the shop would look like to visitors after approval. */
async function preview(ctx: QueryCtx, shop: Doc<"shops">, request: Doc<"templateRequests">) {
  const lookDoc = await lookRow(ctx, shop._id);
  const candidate = withTemplate(lookDoc?.published ?? FREE_LOOK, request.toTemplate);
  const products = await ctx.db
    .query("products")
    .withIndex("by_shopId", (q) => q.eq("shopId", shop._id))
    .order("desc")
    .take(200);
  const visible = visibleProductIds(products, (await getEntitlements(ctx, shop)).limits);
  return {
    look: await resolveWithUrl(ctx, await shownFor(ctx, shop, lookDoc, candidate)),
    products: await Promise.all(
      products
        .filter((p) => visible.has(p._id))
        .slice(0, PREVIEW_PRODUCTS)
        .map(async (p) => ({
          _id: p._id,
          name: p.name,
          price: p.price,
          category: p.category,
          soldOut: p.soldOut,
          coverUrl: p.imageIds[0] ? await ctx.storage.getUrl(p.imageIds[0]) : null,
          featured: p.featured === true,
        })),
    ),
  };
}

/** One request with what the admin needs to decide. Null if unknown. */
export const get = adminQuery({
  permission: "templateRequests.view",
  args: { requestId: v.string() },
  handler: async (ctx, args) => {
    const requestId = ctx.db.normalizeId("templateRequests", args.requestId);
    const request = requestId ? await ctx.db.get("templateRequests", requestId) : null;
    if (!request) return null;
    const shop = await ctx.db.get("shops", request.shopId);
    if (!shop) return null;
    const [owner, requester, decidedBy, history] = await Promise.all([
      ctx.db.get("users", shop.ownerId),
      ctx.db.get("users", request.requesterId),
      request.decidedById ? ctx.db.get("users", request.decidedById) : null,
      ctx.db
        .query("templateRequests")
        .withIndex("by_shopId", (q) => q.eq("shopId", shop._id))
        .order("desc")
        .take(21),
    ]);
    return {
      request: {
        ...toRow(request),
        decisionReason: request.decisionReason ?? null,
        decidedByEmail: decidedBy?.email ?? null,
        requesterEmail: requester?.email ?? null,
        revertedAt: request.revertedAt ?? null,
      },
      shop: {
        _id: shop._id,
        name: shop.name,
        slug: shop.slug,
        status: shop.status ?? ("active" as const),
        ownerEmail: owner?.email ?? null,
        language: shop.language,
        currency: shop.currency,
        categories: await shopCategoriesInUse(ctx, shop._id, { includeHidden: true }),
        description: shop.description ?? null,
        city: shop.city,
        country: shop.country,
        whatsappNumber: shop.whatsappNumber,
        logoUrl: shop.logoId ? await ctx.storage.getUrl(shop.logoId) : null,
      },
      /** The plan includes the requested template (approval needs it). */
      planAllows: request.toTemplate === FREE_TEMPLATE || (await hasFeature(ctx, shop, "allTemplates")),
      preview: request.status === "pending" ? await preview(ctx, shop, request) : null,
      history: history.filter((r) => r._id !== request._id).slice(0, 20).map(toRow),
      isOwnShop: await belongsToShop(ctx, ctx.user._id, shop),
    };
  },
});

/** Refuses the caller's own shop without `decideOwn`; true when they're deciding for their own (logged). */
async function ownShopDecision(ctx: QueryCtx, access: Access, shop: Doc<"shops">): Promise<boolean> {
  if (!hasPermission(access, "templateRequests.decideOwn")) {
    await assertNotOwnShop(ctx, access, shop);
    return false;
  }
  return await belongsToShop(ctx, access.user._id, shop);
}

async function loadPending(ctx: QueryCtx, requestId: Doc<"templateRequests">["_id"]) {
  const request = await ctx.db.get("templateRequests", requestId);
  if (!request) fail("NOT_FOUND");
  if (request.status !== "pending") fail("REQUEST_NOT_PENDING");
  const shop = await ctx.db.get("shops", request.shopId);
  if (!shop) fail("NOT_FOUND");
  return { request, shop };
}

/** Approves: the template goes live at once, and the shop can undo it for a few days. */
export const approve = adminMutation({
  permission: "templateRequests.decide",
  args: { requestId: v.id("templateRequests") },
  returns: v.null(),
  handler: async (ctx, { requestId }) => {
    const { request, shop } = await loadPending(ctx, requestId);
    const ownShop = await ownShopDecision(ctx, ctx.access, shop);
    if (shop.status === "suspended") fail("SHOP_SUSPENDED");
    const to = request.toTemplate;
    if (to !== FREE_TEMPLATE) await requireCan(ctx, shop, { kind: "feature", feature: "allTemplates" });
    if (liveTemplate(await lookRow(ctx, shop._id)) === to) fail("TEMPLATE_REQUEST_SAME");

    const now = Date.now();
    await closeReverts(ctx, shop._id);
    const { from, addedSections } = await applyTemplate(ctx, shop._id, to, now);
    const revertUntil = now + TEMPLATE_REVERT_DAYS * DAY_MS;
    await ctx.db.patch("templateRequests", requestId, {
      status: "approved",
      fromTemplate: from,
      decidedById: ctx.user._id,
      decidedAt: now,
      addedSections,
      revertUntil,
    });
    await ctx.scheduler.runAt(revertUntil, internal.templateRequests.endRevert, { requestId });

    await notify(ctx, {
      data: { type: "templateRequest.approved", requestId, template: to },
      to: { shop },
      dedupeKey: `tr.decided:${requestId}`,
    });
    await sendTemplateDecisionEmail(ctx, shop, { template: to, reason: null });
    // Attributed to who asked, so the shop's history never names the admin.
    await logShopActivity(ctx, shop, {
      actor: { _id: request.requesterId },
      kind: "template.switched",
      targetId: requestId,
      targetLabel: TEMPLATE_NAMES[to],
    });
    await logAdminAction(ctx, {
      actor: ctx.user,
      action: "templateRequest.approved",
      targetType: "shop",
      targetId: shop._id,
      targetLabel: shop.name,
      details: { requestId, from, to, ...(ownShop ? { ownShop } : {}) },
    });
    return null;
  },
});

/** Rejects with a reason the seller will see. Nothing changes on the shop. */
export const reject = adminMutation({
  permission: "templateRequests.decide",
  args: { requestId: v.id("templateRequests"), reason: v.string() },
  returns: v.null(),
  handler: async (ctx, { requestId, reason }) => {
    if (reasonProblem(reason, DECISION_REASON_MIN, DECISION_REASON_MAX) !== null) fail("REASON_INVALID");
    const { request, shop } = await loadPending(ctx, requestId);
    const ownShop = await ownShopDecision(ctx, ctx.access, shop);
    const cleanReason = reason.trim();
    const to = request.toTemplate;
    await ctx.db.patch("templateRequests", requestId, {
      status: "rejected",
      decidedById: ctx.user._id,
      decidedAt: Date.now(),
      decisionReason: cleanReason,
    });
    await notify(ctx, {
      data: { type: "templateRequest.rejected", requestId, template: to, reason: cleanReason },
      to: { shop },
      dedupeKey: `tr.decided:${requestId}`,
    });
    await sendTemplateDecisionEmail(ctx, shop, { template: to, reason: cleanReason });
    await logShopActivity(ctx, shop, {
      actor: { _id: request.requesterId },
      kind: "template.requestRejected",
      targetId: requestId,
      targetLabel: TEMPLATE_NAMES[to],
    });
    await logAdminAction(ctx, {
      actor: ctx.user,
      action: "templateRequest.rejected",
      targetType: "shop",
      targetId: shop._id,
      targetLabel: shop.name,
      details: { requestId, to, reason: cleanReason, ...(ownShop ? { ownShop } : {}) },
    });
    return null;
  },
});
