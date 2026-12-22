import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import type { Language } from "../lib/catalog";
import { CLAIM_TTL_DAYS, OFFER_TTL_DAYS, claimPath } from "../lib/assisted";
import { sendEmail } from "./send";
import { claimLinkEmail, shopOfferEmail } from "./templates/assisted";

/**
 * Assisted shop emails (CLAUDE.md "Assisted shops", "Emails"): they only
 * schedule the send (`sendEmail`) and return false when `SITE_URL` isn't
 * set, so the admin shares the link another way. `to` is already normalized.
 */
function siteUrl(): string | null {
  const url = process.env.SITE_URL?.replace(/\/+$/, "");
  if (!url) console.warn("[email] SITE_URL is not set: assisted shop email skipped");
  return url ?? null;
}

export async function sendClaimEmail(
  ctx: MutationCtx,
  input: { to: string; language: Language; shop: Doc<"shops">; token: string },
): Promise<boolean> {
  const base = siteUrl();
  if (!base) return false;
  await sendEmail(ctx, {
    to: input.to,
    ...claimLinkEmail(input.language, {
      shopName: input.shop.name,
      claimUrl: `${base}${claimPath(input.token)}`,
      days: CLAIM_TTL_DAYS,
    }),
  });
  return true;
}

export async function sendShopOfferEmail(
  ctx: MutationCtx,
  input: { to: string; language: Language; shop: Doc<"shops"> },
): Promise<boolean> {
  const base = siteUrl();
  if (!base) return false;
  await sendEmail(ctx, {
    to: input.to,
    ...shopOfferEmail(input.language, {
      shopName: input.shop.name,
      reviewUrl: `${base}/login?next=${encodeURIComponent("/onboarding/offer")}`,
      days: OFFER_TTL_DAYS,
    }),
  });
  return true;
}
