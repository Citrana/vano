import { HOUR, MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { components } from "../_generated/api";
import { AUTH_MAX_FAILED_PER_HOUR } from "./authCodes";

/**
 * App rate limits (the component rolls back with the mutation and is safe
 * under concurrency, unlike a hand-rolled counter).
 */
export const rateLimiter = new RateLimiter(components.rateLimiter, {
  /**
   * Per shop: one code a minute, about five an hour. Token buckets refill
   * from each send (no window boundary a quick burst could straddle).
   */
  phoneCodeBurst: { kind: "token bucket", rate: 1, period: MINUTE, capacity: 1 },
  phoneCodeHourly: { kind: "token bucket", rate: 5, period: HOUR, capacity: 5 },
  /**
   * Wrong discount code attempts (CLAUDE.md "Discount codes"), against
   * guessing: per visitor of a shop (a burst of 5, then 10 an hour) and per
   * shop (a burst of 30, then 100 an hour, so rotating visitor ids doesn't
   * help). Valid codes never count.
   */
  discountCodeVisitor: { kind: "token bucket", rate: 10, period: HOUR, capacity: 5 },
  discountCodeShop: { kind: "token bucket", rate: 100, period: HOUR, capacity: 30 },
  /** Admin "Send test email" (CLAUDE.md "Emails"), per admin: a burst of 3, then 10 an hour. */
  /** Sellers' category suggestions (CLAUDE.md "Categories"), per shop: a burst of 3, then 5 a day. */
  categorySuggestion: { kind: "token bucket", rate: 5, period: 24 * HOUR, capacity: 3 },
  testEmail: { kind: "token bucket", rate: 10, period: HOUR, capacity: 3 },
  /** Admin campaign "Send test to me" (CLAUDE.md "Campaign emails"), per admin: a burst of 5, then 20 an hour. */
  campaignTest: { kind: "token bucket", rate: 20, period: HOUR, capacity: 5 },
  /**
   * Sign-up / reset code emails (CLAUDE.md "Auth codes"), per email
   * address: the first code plus one quick resend, then one a minute, and
   * at most six an hour. Reset requests count for every address, existing
   * or not, so the limit never tells whether an account exists.
   */
  authCodeBurst: { kind: "token bucket", rate: 1, period: MINUTE, capacity: 2 },
  authCodeHourly: { kind: "token bucket", rate: 6, period: HOUR, capacity: 6 },
  /**
   * Wrong answers to the reset code check (`authCodes.checkResetCode`), per
   * email, against guessing: the same budget as Convex Auth's own.
   */
  /**
   * Team invites created or renewed (CLAUDE.md "Team accounts"), per shop:
   * a burst of 5, then 3 an hour (each may send an email). On top of the
   * seats: pending invites never exceed the plan's free member slots.
   */
  /** Assisted shops an admin creates or re-sends a claim link for (CLAUDE.md "Assisted shops"), per admin: a burst of 5, then 10 an hour. */
  assistedShop: { kind: "token bucket", rate: 10, period: HOUR, capacity: 5 },
  teamInvite: { kind: "token bucket", rate: 3, period: HOUR, capacity: 5 },
  resetCodeCheck: { kind: "token bucket", rate: AUTH_MAX_FAILED_PER_HOUR, period: HOUR, capacity: AUTH_MAX_FAILED_PER_HOUR },
  /**
   * Sign-up attempts per email address, new or already registered (the
   * guard in lib/authFlows.ts), before anything is looked up or sent: a
   * burst of 5, then 10 an hour. Convex Auth gives actions no client IP,
   * so there is no per-IP limit; the code / notice emails also use
   * `authCodeBurst` / `authCodeHourly` for the same address.
   */
  signupAttempt: { kind: "token bucket", rate: 10, period: HOUR, capacity: 5 },
});
