/**
 * Prices a basket for one bundle (CLAUDE.md "Bundles"). Pure; the public
 * basket, the recorded sale and the seller's preview all call it, so the
 * browser never decides a price.
 *
 * Items beyond a full bundle pay their own price (7 items at "any 3" =
 * 2 bundles + 1 normal). The customer pays the least: the most expensive
 * items are bundled first, and a bundle is made only while it is lower
 * than what its items cost on their own.
 */

export type BasketPrice = {
  /** Indexes (into the input) of each full bundle. */
  groups: number[][];
  /** Indexes of the items that pay their own price. */
  loose: number[];
  bundles: number;
  /** What the customer pays in total. */
  total: number;
  /** What the same items cost without the bundle, minus `total` (0 when none). */
  saving: number;
  /** Items still needed for the next bundle (0 when the count fills bundles exactly). */
  missing: number;
};

export function priceBasket(units: readonly number[], quantity: number, bundlePrice: number): BasketPrice {
  const order = units.map((_, i) => i).sort((a, b) => units[b]! - units[a]! || a - b);
  const groups: number[][] = [];
  const full = Math.floor(order.length / quantity);
  for (let g = 0; g < full; g++) {
    const chunk = order.slice(g * quantity, (g + 1) * quantity);
    const cost = chunk.reduce((sum, i) => sum + units[i]!, 0);
    if (cost <= bundlePrice) break;
    groups.push(chunk);
  }
  const loose = order.slice(groups.length * quantity);
  const bundled = groups.length * bundlePrice;
  const total = bundled + loose.reduce((sum, i) => sum + units[i]!, 0);
  const normal = units.reduce((sum, u) => sum + u, 0);
  const rest = units.length % quantity;
  return {
    groups,
    loose,
    bundles: groups.length,
    total,
    saving: normal - total,
    missing: rest === 0 && units.length > 0 ? 0 : quantity - rest,
  };
}

/**
 * Spreads one bundle's price over its items in proportion to what they
 * cost on their own (whole minor units that add up exactly; the leftover
 * goes to the dearest items first). Used for recorded sales, one row per item.
 */
export function allocateBundle(units: readonly number[], bundlePrice: number): number[] {
  const sum = units.reduce((a, b) => a + b, 0);
  if (sum <= 0) return units.map(() => 0);
  const shares = units.map((u) => Math.floor((bundlePrice * u) / sum));
  let left = bundlePrice - shares.reduce((a, b) => a + b, 0);
  const order = units.map((_, i) => i).sort((a, b) => units[b]! - units[a]! || a - b);
  for (let k = 0; left > 0; k = (k + 1) % order.length, left--) shares[order[k]!]! += 1;
  return shares;
}
