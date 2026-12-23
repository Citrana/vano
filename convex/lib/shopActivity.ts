import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { isSupportSession } from "./supportSession";
import type { ActivityDetails, ActivityKind } from "./team";

/**
 * The shop's activity history: who did what (CLAUDE.md "Team accounts").
 * The ONLY writer of `shopActivity`, called in the same mutation as the
 * change, so the history never misses a change or records one that rolled
 * back. Logged on every plan; the page that reads it is Business only.
 */
export async function logShopActivity(
  ctx: MutationCtx,
  shop: Pick<Doc<"shops">, "_id">,
  entry: {
    actor: Pick<Doc<"users">, "_id">;
    kind: ActivityKind;
    targetId?: string;
    /** Snapshot (product, offer or member name) so it survives deletion. */
    targetLabel: string;
    details?: ActivityDetails;
  },
): Promise<Id<"shopActivity">> {
  // An admin acting in support mode is shown as "Shopvano support", never by name.
  const actor = await ctx.db.get("users", entry.actor._id);
  const viaSupport = actor?.supportShopId === shop._id && (await isSupportSession(ctx, actor, shop._id));
  return await ctx.db.insert("shopActivity", {
    shopId: shop._id,
    viaSupport: viaSupport || undefined,
    actorId: entry.actor._id,
    kind: entry.kind,
    targetId: entry.targetId,
    targetLabel: entry.targetLabel,
    details: entry.details,
    at: Date.now(),
  });
}
