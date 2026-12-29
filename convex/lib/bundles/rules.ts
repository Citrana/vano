import { priceProblem } from "../money";
import { scheduleProblem } from "../looks/schedule";
import { saleAppliesTo } from "../sales/active";
import type { BundleGroup } from "./validators";

/**
 * Limits and rules for bundles (CLAUDE.md "Bundles"). Pure; the editor,
 * `convex/bundles.ts` and the public basket use the same ones.
 */

export const BUNDLE_NAME_MIN = 2;
export const BUNDLE_NAME_MAX = 60;
export const BUNDLE_QUANTITY_MIN = 2;
export const BUNDLE_QUANTITY_MAX = 10;
/** Saved bundles per shop (running, scheduled, paused and ended). */
export const BUNDLES_MAX = 20;
/** Most lines a basket can hold (bounds the public query). */
export const BASKET_MAX = BUNDLE_QUANTITY_MAX * 10;

export function bundleNameProblem(name: string): "length" | null {
  const n = name.trim().length;
  return n >= BUNDLE_NAME_MIN && n <= BUNDLE_NAME_MAX ? null : "length";
}

export function bundleQuantityProblem(quantity: number): "range" | null {
  return Number.isInteger(quantity) && quantity >= BUNDLE_QUANTITY_MIN && quantity <= BUNDLE_QUANTITY_MAX ? null : "range";
}

/** The bundle price: a valid price and at least 1 per item (so each item can carry a share). */
export function bundlePriceProblem(price: number, quantity: number): "price" | null {
  return priceProblem(price) === null && price >= quantity ? null : "price";
}

export type BundleScheduleProblem = "order" | "tooFar" | "tooLong";

/** The event banner rules; both dates are optional (no end = until paused). */
export function bundleScheduleProblem(
  schedule: { startsAt?: number; endsAt?: number },
  now: number,
): BundleScheduleProblem | null {
  return scheduleProblem(schedule, now);
}

type Member = { _id: string; category: Parameters<typeof saleAppliesTo>[1]["category"]; price: number; soldOut: boolean };

/** Products of the group a customer can take right now (visible ones are passed in). */
export function eligibleProducts<P extends Member>(group: BundleGroup, products: readonly P[]): P[] {
  return products.filter((p) => !p.soldOut && saleAppliesTo(group, p));
}

/** The group's cheapest `quantity` prices, added up (null when it has fewer products). */
export function cheapestSum(prices: readonly number[], quantity: number): number | null {
  if (prices.length < quantity) return null;
  return [...prices].sort((a, b) => a - b).slice(0, quantity).reduce((a, b) => a + b, 0);
}

/**
 * A warning (never a block): the bundle price is not lower than the
 * cheapest `quantity` items of the group, so nobody saves. `prices` are
 * what customers pay now (sale price when one runs).
 */
export function bundleWarning(prices: readonly number[], quantity: number, price: number): "notLower" | null {
  const sum = cheapestSum(prices, quantity);
  return sum !== null && price >= sum ? "notLower" : null;
}

/** For lists and badges: the same words as a sale (no end = never "ended"). */
export function bundleStatusAt(
  bundle: { startsAt: number; endsAt?: number | null; paused: boolean; adminPause?: { at: number; reason: string } | null },
  now: number,
): "scheduled" | "running" | "paused" | "ended" {
  const end = bundle.endsAt ?? Number.POSITIVE_INFINITY;
  if (now >= end) return "ended";
  if (bundle.paused || (bundle.adminPause !== undefined && bundle.adminPause !== null)) return "paused";
  return now < bundle.startsAt ? "scheduled" : "running";
}
