import { v, type Infer } from "convex/values";
import { languageValidator } from "../catalog";
import { planIdValidator } from "../plans";

/**
 * Campaign emails (CLAUDE.md "Campaign emails"): the shared types. Account
 * emails (codes, receipts, invites, trial reminders, welcome) never use
 * these and are never affected by opt-outs.
 */

/** marketing / tips follow the seller's opt-out and carry an unsubscribe link; notice is a service announcement. */
export const CAMPAIGN_TYPES = ["marketing", "tips", "notice"] as const;
export const campaignTypeValidator = v.union(v.literal("marketing"), v.literal("tips"), v.literal("notice"));
export type CampaignType = Infer<typeof campaignTypeValidator>;

export const OPT_OUT_TYPES = ["marketing", "tips"] as const;
export type OptOutType = (typeof OPT_OUT_TYPES)[number];
export function isOptOutType(type: CampaignType): type is OptOutType {
  return type !== "notice";
}

export const campaignStatusValidator = v.union(
  v.literal("draft"),
  v.literal("scheduled"),
  v.literal("sending"),
  v.literal("done"),
  v.literal("cancelled"),
);
export type CampaignStatus = Infer<typeof campaignStatusValidator>;

export const recipientStatusValidator = v.union(
  v.literal("queued"),
  v.literal("sent"),
  v.literal("failed"),
  v.literal("skipped"),
  v.literal("cancelled"),
);
export type RecipientStatus = Infer<typeof recipientStatusValidator>;

export const skipReasonValidator = v.union(
  v.literal("optedOut"),
  v.literal("suspended"),
  v.literal("noEmail"),
);
export type SkipReason = Infer<typeof skipReasonValidator>;

export const blockValidator = v.union(
  v.object({ type: v.literal("text"), text: v.string() }),
  v.object({
    type: v.literal("image"),
    storageId: v.id("_storage"),
    alt: v.string(),
    /** Optional https link opened by tapping the image. */
    link: v.optional(v.string()),
  }),
  v.object({ type: v.literal("button"), label: v.string(), url: v.string() }),
);
export type CampaignBlock = Infer<typeof blockValidator>;

export const languageContentValidator = v.object({ subject: v.string(), blocks: v.array(blockValidator) });
export type LanguageContent = Infer<typeof languageContentValidator>;

/** English is required; French may be empty (recipients then get English). */
export const contentValidator = v.object({ en: languageContentValidator, fr: languageContentValidator });
export type CampaignContent = Infer<typeof contentValidator>;

export const segmentValidator = v.object({
  /** Effective plan (an expired or ended plan counts as free). */
  plan: v.optional(planIdValidator),
  trial: v.optional(v.union(v.literal("trialing"), v.literal("ended"), v.literal("never"))),
  noProducts: v.optional(v.boolean()),
  /** No sign-in for at least this many days. */
  inactiveDays: v.optional(v.number()),
  country: v.optional(v.string()),
  city: v.optional(v.string()),
  language: v.optional(languageValidator),
});
export type Segment = Infer<typeof segmentValidator>;

export const campaignAudienceValidator = v.union(
  v.object({ kind: v.literal("user"), userId: v.id("users") }),
  v.object({ kind: v.literal("picked"), userIds: v.array(v.id("users")) }),
  v.object({ kind: v.literal("segment"), segment: segmentValidator }),
);
export type CampaignAudience = Infer<typeof campaignAudienceValidator>;
