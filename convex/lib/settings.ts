import type { TemplateId } from "./templates/registry";
import type { MutationCtx, QueryCtx } from "../_generated/server";

/**
 * Platform settings (CLAUDE.md "Roles & permissions"), shared by the
 * server and the admin settings form. One `platformSettings` document;
 * when it doesn't exist yet the defaults apply: sign-up open, no
 * announcement, template switches reviewed.
 */

export const ANNOUNCEMENT_MAX = 280;

export type Announcement = { en: string; fr: string };
export type PlatformSettings = {
  signupEnabled: boolean;
  announcement: Announcement | null;
  /** Switching a live shop's template needs an admin's approval. */
  templateApproval: boolean;
  /** Templates sellers can no longer choose (never Classic). */
  disabledTemplates: TemplateId[];
  /** Resend's daily sending limit; campaigns use what's left of it (CLAUDE.md "Campaign emails"). */
  emailDailyLimit: number;
};

/** Resend's free plan. */
export const DEFAULT_DAILY_EMAIL_LIMIT = 100;
export const DAILY_EMAIL_LIMIT_MAX = 100_000;

export const DEFAULT_SETTINGS: PlatformSettings = {
  signupEnabled: true,
  announcement: null,
  templateApproval: true,
  disabledTemplates: [],
  emailDailyLimit: DEFAULT_DAILY_EMAIL_LIMIT,
};

/**
 * Both empty = no announcement. Otherwise both languages are required so
 * every seller can read it in theirs.
 */
export function announcementProblem({ en, fr }: Announcement): "both_required" | "too_long" | null {
  const a = en.trim();
  const b = fr.trim();
  if (a === "" && b === "") return null;
  if (a === "" || b === "") return "both_required";
  if (a.length > ANNOUNCEMENT_MAX || b.length > ANNOUNCEMENT_MAX) return "too_long";
  return null;
}

export async function settingsDoc(ctx: QueryCtx | MutationCtx) {
  return await ctx.db.query("platformSettings").first();
}

export async function readSettings(ctx: QueryCtx | MutationCtx): Promise<PlatformSettings> {
  const doc = await settingsDoc(ctx);
  if (!doc) return DEFAULT_SETTINGS;
  return {
    signupEnabled: doc.signupEnabled,
    announcement: doc.announcement ?? null,
    templateApproval: doc.templateApproval ?? true,
    disabledTemplates: doc.disabledTemplates ?? [],
    emailDailyLimit: doc.emailDailyLimit ?? DEFAULT_DAILY_EMAIL_LIMIT,
  };
}
