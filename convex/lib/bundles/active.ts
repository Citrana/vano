import { saleAppliesTo } from "../sales/active";
import type { BundleGroup } from "./validators";

/** The bundle a visitor sees on a product: what to show on its badge. */
export type PublicBundleBadge = { id: string; quantity: number; price: number };

type LiveBundle = { _id: string; quantity: number; price: number; group: BundleGroup };

/**
 * The live bundle that covers a product, as its badge (CLAUDE.md
 * "Bundles"): the lowest price per item wins, then the lowest id. Null
 * for a sold-out product (it can't be taken) or when none covers it.
 */
export function bundleBadgeFor(
  product: { _id: string; category: Parameters<typeof saleAppliesTo>[1]["category"]; soldOut: boolean },
  bundles: readonly LiveBundle[],
): PublicBundleBadge | null {
  if (product.soldOut) return null;
  let best: LiveBundle | null = null;
  for (const b of bundles) {
    if (!saleAppliesTo(b.group, product)) continue;
    if (best === null || b.price * best.quantity < best.price * b.quantity || (b.price * best.quantity === best.price * b.quantity && b._id < best._id)) best = b;
  }
  return best ? { id: best._id, quantity: best.quantity, price: best.price } : null;
}
