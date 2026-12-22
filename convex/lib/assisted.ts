import { v, type Infer } from "convex/values";
import type { Doc } from "../_generated/dataModel";

/**
 * Assisted shops (CLAUDE.md "Assisted shops"): the pure rules. A Shopvano admin
 * with `shops.support` helps a shop in support mode, only while the shop
 * lets them in: it is waiting for its owner (unclaimed / offered), or the
 * owner turned on "Let Shopvano help me" (`supportUntil`).
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** "Let Shopvano help me" lasts this long, then ends by itself (revocable any time). */
export const SUPPORT_GRANT_DAYS = 7;
export const SUPPORT_GRANT_MS = SUPPORT_GRANT_DAYS * DAY_MS;
/** A claim link works this long (one-time). */
export const CLAIM_TTL_DAYS = 7;
export const CLAIM_TTL_MS = CLAIM_TTL_DAYS * DAY_MS;
/** An offered shop waits this long for its owner, then is deleted. */
export const OFFER_TTL_DAYS = 14;
export const OFFER_TTL_MS = OFFER_TTL_DAYS * DAY_MS;
/** Claim rows ended this long ago are deleted by `assistedJobs.cleanup`. */
export const CLAIM_KEEP_DAYS = 30;

/**
 * `unclaimed`: created by an admin for someone with no account; its owner is
 * a placeholder account until the claim link is used. `pendingAcceptance`:
 * created under an existing account, hidden from visitors until the owner
 * accepts. A missing field = an ordinary shop.
 */
export const assistedStateValidator = v.union(v.literal("unclaimed"), v.literal("pendingAcceptance"));
export type AssistedState = Infer<typeof assistedStateValidator>;

export const claimStatusValidator = v.union(v.literal("pending"), v.literal("used"), v.literal("revoked"));

/**
 * May Shopvano support edit this shop? The one rule, checked on every call.
 * `now` is omitted by queries (they never read the clock): a grant counts
 * until `assistedJobs.endGrant` clears it at its end; mutations pass `now`.
 */
export function supportAllowed(
  shop: Pick<Doc<"shops">, "assistedState" | "supportUntil">,
  now?: number,
): boolean {
  if (shop.assistedState !== undefined) return true;
  if (shop.supportUntil === undefined) return false;
  return now === undefined || shop.supportUntil > now;
}

/** True while the shop is hidden from visitors (offered, not accepted yet). */
export function hiddenUntilAccepted(shop: Pick<Doc<"shops">, "assistedState">): boolean {
  return shop.assistedState === "pendingAcceptance";
}

/** Where the claim link points (the `claim` route, reserved in `slug.ts`). */
export function claimPath(token: string): string {
  return `/claim/${token}`;
}

/** The day ("YYYY-MM-DD", UTC) used to send one "support edited" notice a day. */
export function supportDayKey(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}
