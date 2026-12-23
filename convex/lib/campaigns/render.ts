import type { Id } from "../../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../../_generated/server";
import { campaignEmail } from "../../emails/templates/campaign";
import type { EmailContent } from "../../emails/send";
import type { Language } from "../catalog";
import { contentFor, imageIdsOf } from "./rules";
import { makeUnsubscribeToken, unsubscribeSecret } from "./token";
import { isOptOutType, type CampaignContent, type CampaignType } from "./types";

/**
 * Builds the email one recipient gets (or the preview / test): their
 * language's content, storage URLs for images, an unsubscribe link for
 * marketing and tips. Used by the admin preview, the test send and the
 * sending job, so they always match.
 */
export async function imageUrlsOf(ctx: QueryCtx | MutationCtx, content: CampaignContent): Promise<Map<string, string>> {
  const urls = new Map<string, string>();
  for (const id of imageIdsOf(content)) {
    const url = await ctx.storage.getUrl(id);
    if (url) urls.set(id, url);
  }
  return urls;
}

export function siteUrl(): string | null {
  const url = process.env.SITE_URL;
  return url ? url.replace(/\/+$/, "") : null;
}

export async function buildCampaignEmail(
  ctx: QueryCtx | MutationCtx,
  args: {
    content: CampaignContent;
    type: CampaignType;
    language: Language;
    /** Whom the unsubscribe link belongs to. Omitted in the admin preview. */
    userId?: Id<"users">;
    test?: boolean;
    imageUrls?: ReadonlyMap<string, string>;
  },
): Promise<EmailContent & { language: Language }> {
  const picked = contentFor(args.content, args.language);
  let unsubscribeUrl: string | undefined;
  if (isOptOutType(args.type)) {
    const secret = unsubscribeSecret();
    const site = siteUrl();
    if (args.userId && secret && site) {
      unsubscribeUrl = `${site}/unsubscribe/${await makeUnsubscribeToken(args.userId, args.type, secret)}`;
    } else if (!args.userId && site) {
      unsubscribeUrl = `${site}/unsubscribe/preview`;
    }
  }
  const imageUrls = args.imageUrls ?? (await imageUrlsOf(ctx, args.content));
  return {
    language: picked.language,
    ...campaignEmail(picked.language, { content: picked.content, imageUrls, unsubscribeUrl, test: args.test }),
  };
}

/** Can marketing / tips emails carry a working unsubscribe link? Without it they must not be sent. */
export function canSendOptOutEmails(): boolean {
  return unsubscribeSecret() !== null && siteUrl() !== null;
}
