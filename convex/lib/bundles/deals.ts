/**
 * What the Bundles page promises (CLAUDE.md "Bundles"). Pure.
 *
 * "Save up to": what the N dearest items cost alone minus the bundle
 * price, so it is the most a customer can save. A deal is listed only when
 * the group has at least N products to take and that saving is above zero.
 */

export function dealSaving(units: readonly number[], quantity: number, price: number): number {
  if (units.length < quantity) return 0;
  const dearest = [...units].sort((a, b) => b - a).slice(0, quantity).reduce((a, b) => a + b, 0);
  return Math.max(0, dearest - price);
}

export function isUsableDeal(units: readonly number[], quantity: number, price: number): boolean {
  return units.length >= quantity && dealSaving(units, quantity, price) > 0;
}
