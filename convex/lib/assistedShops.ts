import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { cleanShopInput, type ShopInput } from "../shops";
import { accessOf } from "./access";
import { canOpenShop, isUnverifiedLogin, passwordAccountOf } from "./accounts";
import { normalizeEmail } from "./credentials";
import { fail } from "./errors";
import { findShopByOwner } from "./shopAccess";
import { slugHolder } from "./shopChanges";
import { INVITE_TOKEN_BYTES } from "./team";
import { newToken, sha256Hex } from "../verification/codes";

/**
 * Everything an admin's "Create assisted shop" checks before anything is
 * written (CLAUDE.md "Assisted shops"). One function, used by the preview
 * (`admin/assistedShops.preview`, which turns the thrown code into a
 * result) and by `create`, so the admin sees exactly the error the
 * creation would give.
 */

export type AssistedOwner =
  /** No account with this address: a placeholder owns the shop until the claim link is used. */
  | { mode: "new" }
  /** An account exists: the shop is offered to it and waits for the owner's answer. */
  | { mode: "existing"; owner: Doc<"users"> };

export type PreparedAssistedShop = { email: string; input: ShopInput; owner: AssistedOwner };

export async function prepareAssistedShop(
  ctx: QueryCtx,
  admin: Doc<"users">,
  args: ShopInput & { ownerEmail: string },
): Promise<PreparedAssistedShop> {
  const { ownerEmail, ...shop } = args;
  const email = normalizeEmail(ownerEmail);
  if (email === null) fail("EMAIL_INVALID");
  const input = cleanShopInput(shop);
  if ((await slugHolder(ctx, input.slug)) !== null) fail("SLUG_TAKEN");

  const withEmail = await ctx.db
    .query("users")
    .withIndex("email", (q) => q.eq("email", email))
    .take(10);
  const account = withEmail.find((u) => !u.unclaimed);
  if (account) {
    if (account._id === admin._id) fail("CANNOT_MODIFY_SELF");
    // An unverified login may belong to someone squatting the address.
    if (isUnverifiedLogin(await passwordAccountOf(ctx, account._id))) fail("ASSISTED_OWNER_UNVERIFIED");
    if (account.status === "suspended") fail("ASSISTED_OWNER_SUSPENDED");
    // One shop owned per user (CLAUDE.md "Security & ownership").
    if (await findShopByOwner(ctx, account._id)) fail("ASSISTED_OWNER_HAS_SHOP");
    if (!(await canOpenShop(ctx, account, await accessOf(ctx, account)))) fail("ASSISTED_CREATION_CLOSED");
    return { email, input, owner: { mode: "existing", owner: account } };
  }
  // An unclaimed shop already waits for this address: renew its link instead.
  if (withEmail.length > 0) fail("ASSISTED_OWNER_HAS_SHOP");
  return { email, input, owner: { mode: "new" } };
}

/** A fresh one-time claim token and its hash (only the hash is stored). */
export async function newClaimToken(): Promise<{ token: string; tokenHash: string }> {
  const token = newToken(INVITE_TOKEN_BYTES);
  return { token, tokenHash: await sha256Hex(token) };
}
