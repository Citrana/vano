import type { Doc } from "../../_generated/dataModel";
import type { QueryCtx } from "../../_generated/server";
import { getEntitlements } from "../entitlements";
import { shopTimeZone } from "../timeZone";
import { historyCutoffDay } from "./history";

/**
 * The first day of the history the shop's plan shows (`salesHistoryMonths`,
 * null = all). Shared by the Sales and Stock pages; `now` comes from the caller.
 */
export async function historyCutoff(ctx: QueryCtx, shop: Doc<"shops">, now?: number): Promise<string | null> {
  const { limits } = await getEntitlements(ctx, shop, now);
  return historyCutoffDay(limits.salesHistoryMonths, now ?? Date.now(), shopTimeZone(shop));
}
