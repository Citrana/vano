import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { isAdmin, type Access } from "./access";
import { fail } from "./errors";
import { onUserCreated, onUserDeleted } from "./platformStats";
import { ensureBuiltInRoles, findRoleByKey } from "./roles";
import { revokeSessions } from "./sessions";
import { readSettings } from "./settings";
import { inviteStateAt, isInviteToken } from "./team";
import { sha256Hex } from "../verification/codes";

/** How long a seed command's sign-up permission stays valid. */
export const SIGNUP_BYPASS_MS = 5 * 60 * 1000;

/**
 * Account lifecycle hooks, called from the Convex Auth callbacks in
 * `convex/auth.ts` (CLAUDE.md "Roles & permissions").
 */

/**
 * After sign-up: a user without a role becomes an active seller. Nothing
 * from the sign-up form is read, so public sign-up can never pick a role,
 * and an existing role (e.g. a seeded super admin) is never overwritten.
 */
export async function assignSellerRoleIfMissing(
  ctx: MutationCtx,
  userId: Id<"users">,
): Promise<void> {
  const user = await ctx.db.get("users", userId);
  if (!user || user.roleId !== undefined) return;
  const { seller } = await ensureBuiltInRoles(ctx);
  await ctx.db.patch("users", userId, { roleId: seller, status: user.status ?? "active" });
}

/** Why a sign-up is refused: the code the screen shows (depends on the token, never on the email). */
export type SignupRefusal =
  | "SIGNUP_DISABLED"
  | "INVITE_INVALID"
  | "INVITE_EXPIRED"
  | "INVITE_USED"
  | "INVITE_REVOKED"
  | "INVITE_CLAIMED";

export type SignupPermission =
  | { allowed: true; via: "open" }
  | { allowed: true; via: "invite"; invite: Doc<"shopInvites"> }
  | { allowed: true; via: "claim"; claim: Doc<"shopClaims"> }
  | { allowed: true; via: "bypass"; bypass: Doc<"signupBypasses"> }
  | { allowed: false; refusal: SignupRefusal };

/**
 * Whether a new account may be created for `email` (CLAUDE.md "Roles &
 * permissions", "Team accounts"): public sign-up is open (then nothing
 * else matters), or a usable team invite comes with it, or the terminal
 * seed command left a live one-time permission for it. An invite is
 * one-time: once a new account claimed it, it lets no other account in
 * (the claimer itself still passes, e.g. resending its code). Read-only:
 * shared by `assertSignupAllowed` (account creation) and the sign-up guard
 * (`authSignup.signupState`), which must answer registered and new emails
 * alike.
 */
export async function signupAllowed(
  ctx: QueryCtx,
  email: string | undefined,
  token: string | undefined,
  now: number,
): Promise<SignupPermission> {
  if ((await readSettings(ctx)).signupEnabled) return { allowed: true, via: "open" };
  const invite = token === undefined ? null : await inviteForSignup(ctx, token, email, now);
  if (invite && "invite" in invite) return { allowed: true, via: "invite", invite: invite.invite };
  if (invite && "claim" in invite) return { allowed: true, via: "claim", claim: invite.claim };
  const bypass = email
    ? await ctx.db
        .query("signupBypasses")
        .withIndex("by_email", (q) => q.eq("email", email))
        .first()
    : null;
  if (bypass && bypass.expiresAt >= now) return { allowed: true, via: "bypass", bypass };
  return { allowed: false, refusal: invite?.refusal ?? "SIGNUP_DISABLED" };
}

/** The invite behind a sign-up token, or why it can't let an account in. */
async function inviteForSignup(
  ctx: QueryCtx,
  token: string,
  email: string | undefined,
  now: number,
): Promise<{ invite: Doc<"shopInvites"> } | { claim: Doc<"shopClaims"> } | { refusal: SignupRefusal }> {
  if (!isInviteToken(token)) return { refusal: "INVITE_INVALID" };
  const tokenHash = await sha256Hex(token);
  const invite = await ctx.db
    .query("shopInvites")
    .withIndex("by_tokenHash", (q) => q.eq("tokenHash", tokenHash))
    .unique();
  if (invite === null) return await claimForSignup(ctx, tokenHash, email, now);
  const state = inviteStateAt(invite, now);
  if (state === "used") return { refusal: "INVITE_USED" };
  if (state === "revoked") return { refusal: "INVITE_REVOKED" };
  if (state === "expired") return { refusal: "INVITE_EXPIRED" };
  if (invite.claimedBy !== undefined) {
    const claimer = await ctx.db.get("users", invite.claimedBy);
    if (!claimer || claimer.email !== email) return { refusal: "INVITE_CLAIMED" };
  }
  return { invite };
}

/**
 * A claim link (CLAUDE.md "Assisted shops") lets one account in while
 * sign-up is closed, like an invite: only for a pending, unexpired link of
 * a still-unclaimed shop, and once an account used it, only that account.
 * The address is checked by `assistedShops.claimShop`, never here (this
 * answer must not depend on the email).
 */
async function claimForSignup(
  ctx: QueryCtx,
  tokenHash: string,
  email: string | undefined,
  now: number,
): Promise<{ claim: Doc<"shopClaims"> } | { refusal: SignupRefusal }> {
  const claim = await ctx.db
    .query("shopClaims")
    .withIndex("by_tokenHash", (q) => q.eq("tokenHash", tokenHash))
    .unique();
  if (claim === null) return { refusal: "INVITE_INVALID" };
  if (claim.status === "used") return { refusal: "INVITE_USED" };
  if (claim.status === "revoked") return { refusal: "INVITE_REVOKED" };
  if (claim.expiresAt <= now) return { refusal: "INVITE_EXPIRED" };
  if (claim.claimedBy !== undefined) {
    const claimer = await ctx.db.get("users", claim.claimedBy);
    if (!claimer || claimer.email !== email) return { refusal: "INVITE_CLAIMED" };
  }
  return { claim };
}

/**
 * While public sign-up is closed, refuses a new account (`signupAllowed`),
 * uses up the seed command's one-time permission, and records which invite
 * let the account in: the invite is claimed by it (no other account can
 * use the link) and the account is marked (`signedUpWithInvite`, it can't
 * open a shop while sign-up stays closed, `canOpenShop`). Same transaction
 * as the account, so two sign-ups with one link can't both claim it.
 * Throwing aborts it: the account is never created.
 */
async function assertSignupAllowed(ctx: MutationCtx, user: Doc<"users">): Promise<void> {
  const result = await signupAllowed(ctx, user.email, user.pendingInvite, Date.now());
  if (!result.allowed) fail(result.refusal);
  if (result.via === "bypass") await ctx.db.delete("signupBypasses", result.bypass._id);
  if (result.via === "claim" && result.claim.claimedBy === undefined) {
    await ctx.db.patch("shopClaims", result.claim._id, { claimedBy: user._id, claimedAt: Date.now() });
  }
  if (result.via === "invite" && result.invite.claimedBy === undefined) {
    await ctx.db.patch("shopInvites", result.invite._id, { claimedBy: user._id, claimedAt: Date.now() });
    await ctx.db.patch("users", user._id, { signedUpWithInvite: result.invite._id });
  }
}

/**
 * After a new account is created: sign-up must be open (or the seed
 * command or a team invite allowed it), then seller role if missing +
 * users counter. A sign-up's invite token is never kept on the account.
 */
export async function setUpNewAccount(ctx: MutationCtx, userId: Id<"users">): Promise<void> {
  const created = await ctx.db.get("users", userId);
  if (created && created.roleId === undefined) await assertSignupAllowed(ctx, created);
  if (created?.pendingInvite !== undefined) await ctx.db.patch("users", userId, { pendingInvite: undefined });
  await assignSellerRoleIfMissing(ctx, userId);
  const user = await ctx.db.get("users", userId);
  if (user) await onUserCreated(ctx, user);
}

/**
 * Whether this account may open its own shop (CLAUDE.md "Team accounts"):
 * an account that came in through an invite while public sign-up was
 * closed can only join that shop until sign-up opens. Everyone else
 * (existing accounts, admins) is unaffected. The one rule, used by
 * `shops.create` and `users.viewer` (`canCreateShop`).
 */
export async function canOpenShop(ctx: QueryCtx, user: Doc<"users">, access: Access): Promise<boolean> {
  if (user.signedUpWithInvite === undefined || isAdmin(access)) return true;
  return (await readSettings(ctx)).signupEnabled;
}

/** Before every new session (sign-in or sign-up): suspended users can't log in. */
export async function assertCanStartSession(
  ctx: MutationCtx,
  userId: Id<"users">,
): Promise<void> {
  const user = await ctx.db.get("users", userId);
  if (user?.status === "suspended") fail("ACCOUNT_SUSPENDED");
}

/** The user's email + password login (Convex Auth `authAccounts`), if any. */
export async function passwordAccountOf(
  ctx: QueryCtx,
  userId: Id<"users">,
): Promise<Doc<"authAccounts"> | null> {
  return await ctx.db
    .query("authAccounts")
    .withIndex("userIdAndProvider", (q) => q.eq("userId", userId).eq("provider", "password"))
    .unique();
}

/**
 * True when the login exists but its email was never confirmed with the
 * sign-up code (`emailVerified`, what Convex Auth checks before a session).
 * Such an account may belong to someone who registered another person's
 * address: it must never be promoted or marked verified (CLAUDE.md "Roles &
 * permissions"). A user with no login at all can't sign in, so it's not one.
 */
export function isUnverifiedLogin(account: Doc<"authAccounts"> | null): boolean {
  return account !== null && account.emailVerified === undefined;
}

/**
 * Deletes an unverified account so the seed can recreate the address
 * (`seed:superAdmin` with `replaceUnverified`). Refuses (SEED_ACCOUNT_IN_USE)
 * anything that looks used: a verified login, an owned shop, a team
 * membership or a role other than seller. Removes its codes, logins,
 * sessions and user row, and keeps the platform stats in step.
 */
export async function deleteUnverifiedAccount(ctx: MutationCtx, userId: Id<"users">): Promise<Doc<"users">> {
  const user = await ctx.db.get("users", userId);
  if (!user) fail("NOT_FOUND");
  const account = await passwordAccountOf(ctx, userId);
  if (!isUnverifiedLogin(account)) fail("SEED_ACCOUNT_IN_USE", "The account is verified: it is not replaced.");
  const seller = await findRoleByKey(ctx, "seller");
  const ownsShop = await ctx.db
    .query("shops")
    .withIndex("by_ownerId", (q) => q.eq("ownerId", userId))
    .first();
  const membership = await ctx.db
    .query("shopMembers")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .first();
  if (ownsShop || membership || (user.roleId !== undefined && user.roleId !== seller?._id)) {
    fail("SEED_ACCOUNT_IN_USE", "The unverified account owns a shop, belongs to a team or has a role: remove that first.");
  }

  for await (const login of ctx.db
    .query("authAccounts")
    .withIndex("userIdAndProvider", (q) => q.eq("userId", userId))) {
    for await (const code of ctx.db
      .query("authVerificationCodes")
      .withIndex("accountId", (q) => q.eq("accountId", login._id))) {
      await ctx.db.delete("authVerificationCodes", code._id);
    }
    await ctx.db.delete("authAccounts", login._id);
  }
  // An invite it claimed works again for its real invitee.
  for await (const invite of ctx.db
    .query("shopInvites")
    .withIndex("by_claimedBy", (q) => q.eq("claimedBy", userId))) {
    await ctx.db.patch("shopInvites", invite._id, { claimedBy: undefined, claimedAt: undefined });
  }
  await revokeSessions(ctx, userId);
  await onUserDeleted(ctx, user);
  await ctx.db.delete("users", userId);
  return user;
}
