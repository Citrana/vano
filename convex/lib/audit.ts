import { v, type Infer } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

/**
 * History of admin actions (who did what, to whom, when), plus every plan
 * change and payment event (seller checkout, the scheduled expiry job as
 * "system"). Every such mutation calls `logAdminAction` in the same
 * transaction as its write, so the log can never miss a change or record
 * one that rolled back.
 * Labels: `AuditActions.<action>` in `messages/*.json`.
 */
export const AUDIT_ACTIONS = [
  "user.suspend",
  "user.reactivate",
  "user.assignRole",
  "shop.suspend",
  "shop.reactivate",
  "shop.delete",
  "product.hide",
  "product.unhide",
  "product.delete",
  "role.create",
  "role.update",
  "role.delete",
  "settings.update",
  "settings.testEmail",
  "superAdmin.seed",
  "superAdmin.replaceUnverified",
  "subscription.activated",
  "subscription.trialEnded",
  "subscription.expired",
  "subscription.grant",
  "subscription.extend",
  "subscription.downgradeScheduled",
  "subscription.downgradeKept",
  "payment.started",
  "payment.succeeded",
  "payment.failed",
  "payment.pending",
  "payment.cancelled",
  "payment.expired",
  "changeRequest.created",
  "changeRequest.cancelled",
  "changeRequest.approved",
  "changeRequest.rejected",
  "shop.nameChanged",
  "shop.slugChanged",
  "shop.whatsappChanged",
  "shop.lookReset",
  "templateRequest.created",
  "templateRequest.cancelled",
  "templateRequest.approved",
  "templateRequest.rejected",
  "templateRequest.reverted",
  "templates.availability",
  "categorySuggestion.done",
  "categorySuggestion.declined",
  "plans.planUpdated",
  "plans.featureUpdated",
  "plans.pricingUpdated",
  "plans.periodUpdated",
  "plans.reset",
  "planException.granted",
  "planException.revoked",
  "planException.expired",
  "sale.adminPaused",
  "sale.adminDeleted",
  "discountCode.adminPaused",
  "discountCode.adminDeleted",
  "salesRecord.customersViewed",
  "campaign.created",
  "campaign.updated",
  "campaign.testSent",
  "campaign.sent",
  "campaign.scheduled",
  "campaign.cancelled",
] as const;

export const auditActionValidator = v.union(
  v.literal("user.suspend"),
  v.literal("user.reactivate"),
  v.literal("user.assignRole"),
  v.literal("shop.suspend"),
  v.literal("shop.reactivate"),
  v.literal("shop.delete"),
  v.literal("product.hide"),
  v.literal("product.unhide"),
  v.literal("product.delete"),
  v.literal("role.create"),
  v.literal("role.update"),
  v.literal("role.delete"),
  v.literal("settings.update"),
  v.literal("settings.testEmail"),
  v.literal("superAdmin.seed"),
  v.literal("superAdmin.replaceUnverified"),
  v.literal("subscription.activated"),
  v.literal("subscription.trialEnded"),
  v.literal("subscription.expired"),
  v.literal("subscription.grant"),
  v.literal("subscription.extend"),
  v.literal("subscription.downgradeScheduled"),
  v.literal("subscription.downgradeKept"),
  v.literal("payment.started"),
  v.literal("payment.succeeded"),
  v.literal("payment.failed"),
  v.literal("payment.pending"),
  v.literal("payment.cancelled"),
  v.literal("payment.expired"),
  v.literal("changeRequest.created"),
  v.literal("changeRequest.cancelled"),
  v.literal("changeRequest.approved"),
  v.literal("changeRequest.rejected"),
  v.literal("shop.nameChanged"),
  v.literal("shop.slugChanged"),
  v.literal("shop.whatsappChanged"),
  v.literal("shop.lookReset"),
  v.literal("templateRequest.created"),
  v.literal("templateRequest.cancelled"),
  v.literal("templateRequest.approved"),
  v.literal("templateRequest.rejected"),
  v.literal("templateRequest.reverted"),
  v.literal("templates.availability"),
  v.literal("categorySuggestion.done"),
  v.literal("categorySuggestion.declined"),
  v.literal("plans.planUpdated"),
  v.literal("plans.featureUpdated"),
  v.literal("plans.pricingUpdated"),
  v.literal("plans.periodUpdated"),
  v.literal("plans.reset"),
  v.literal("planException.granted"),
  v.literal("planException.revoked"),
  v.literal("planException.expired"),
  v.literal("sale.adminPaused"),
  v.literal("sale.adminDeleted"),
  v.literal("discountCode.adminPaused"),
  v.literal("discountCode.adminDeleted"),
  v.literal("salesRecord.customersViewed"),
  v.literal("support.enter"),
  v.literal("support.exit"),
  v.literal("assistedShop.create"),
  v.literal("assistedShop.claimRenewed"),
  v.literal("assistedShop.claimRevoked"),
  v.literal("campaign.created"),
  v.literal("campaign.updated"),
  v.literal("campaign.testSent"),
  v.literal("campaign.sent"),
  v.literal("campaign.scheduled"),
  v.literal("campaign.cancelled"),
);
export type AuditAction = Infer<typeof auditActionValidator>;

export const auditTargetTypeValidator = v.union(
  v.literal("user"),
  v.literal("shop"),
  v.literal("product"),
  v.literal("role"),
  v.literal("settings"),
  v.literal("subscription"),
  v.literal("payment"),
  v.literal("planConfig"),
  v.literal("campaign"),
);
export type AuditTargetType = Infer<typeof auditTargetTypeValidator>;

export const auditDetailsValidator = v.record(
  v.string(),
  v.union(v.string(), v.number(), v.boolean(), v.null()),
);
export type AuditDetails = Infer<typeof auditDetailsValidator>;

export async function logAdminAction(
  ctx: MutationCtx,
  entry: {
    /** Null for the terminal seed command and scheduled jobs ("system"). */
    actor: Doc<"users"> | null;
    action: AuditAction;
    targetType: AuditTargetType;
    targetId: string;
    /** Snapshot (email, shop or product name) so it survives deletion. */
    targetLabel: string;
    details?: AuditDetails;
  },
): Promise<void> {
  await ctx.db.insert("auditLogs", {
    actorId: entry.actor?._id,
    actorEmail: entry.actor ? (entry.actor.email ?? "") : "system",
    action: entry.action,
    targetType: entry.targetType,
    targetId: entry.targetId,
    targetLabel: entry.targetLabel,
    details: entry.details,
  });
}
