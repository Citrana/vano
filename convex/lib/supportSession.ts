import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { supportDayKey } from "./assisted";
import { notify } from "./notify";
import { belongsToShop } from "./shopAccess";

/**
 * True when `actor` is helping `shopId` as Shopvano support: they entered it
 * and are not its owner or a member (then they act as themselves).
 */
export async function isSupportSession(
  ctx: QueryCtx,
  actor: Doc<"users">,
  shopId: Id<"shops">,
): Promise<boolean> {
  if (actor.supportShopId !== shopId) return false;
  const shop = await ctx.db.get("shops", shopId);
  return shop !== null && !(await belongsToShop(ctx, actor._id, shop));
}

/**
 * Tells the owner that support edited their shop: one notification a day
 * (`dedupeKey`), in the same mutation as the edit. An unclaimed shop has no
 * one to tell (its owner is a placeholder with no login).
 */
export async function noteSupportEdit(ctx: MutationCtx, shop: Doc<"shops">, now: number): Promise<void> {
  const owner = await ctx.db.get("users", shop.ownerId);
  if (!owner || owner.unclaimed) return;
  await notify(ctx, {
    data: { type: "support.edited", shopName: shop.name },
    to: { userId: shop.ownerId },
    dedupeKey: `support.edited:${shop._id}:${supportDayKey(now)}`,
  });
}
