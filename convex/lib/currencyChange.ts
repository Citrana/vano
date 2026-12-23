import { MAX_PRICE_MINOR, SWITCHABLE_CURRENCIES, type Currency } from "./money";

/**
 * Switching a shop's currency (CLAUDE.md "Money"). Pure rules shared by the
 * preview, the mutation and the dialog: nothing is converted unless the
 * seller types an exchange rate, and recorded sales never change.
 */

export const RATE_MIN = 0.0001;
export const RATE_MAX = 100_000;
export const RATE_DECIMALS = 4;
/** Most documents (products, sales, codes) one switch may rewrite. */
export const CONVERT_MAX_DOCS = 1000;
/** Products shown in the preview. */
export const PREVIEW_SAMPLE = 5;

/**
 * Converted prices round to this step (minor units): cents for USD / EUR,
 * whole shillings for KES, 100 FC for CDF.
 */
export const CONVERSION_STEP_MINOR: Record<Currency, number> = {
  USD: 1,
  EUR: 1,
  KES: 100,
  CDF: 10_000,
};

export function isSwitchable(currency: Currency): boolean {
  return (SWITCHABLE_CURRENCIES as readonly string[]).includes(currency);
}

/** "1,5", "130.25" → a rate, or null (not a number, or out of range). */
export function parseRate(input: string): number | null {
  const cleaned = input.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  const rate = Number(cleaned);
  return rateProblem(rate) === null ? rate : null;
}

export function rateProblem(rate: number): "invalid" | null {
  if (!Number.isFinite(rate) || rate < RATE_MIN || rate > RATE_MAX) return "invalid";
  const scaled = rate * 10 ** RATE_DECIMALS;
  return Math.abs(scaled - Math.round(scaled)) < 1e-6 ? null : "invalid";
}

/**
 * `minor × rate`, rounded to the target currency's step, never below one
 * step (unless it was 0: a free cost price stays 0). Null when the result
 * is above the highest price.
 */
export function convertMinor(minor: number, rate: number, to: Currency): number | null {
  if (minor === 0) return 0;
  const step = CONVERSION_STEP_MINOR[to];
  const converted = Math.max(step, Math.round((minor * rate) / step) * step);
  return Number.isSafeInteger(converted) && converted <= MAX_PRICE_MINOR ? converted : null;
}

/** A sale's or code's discount with its money part converted; percent is unchanged. */
export function convertDiscount<D extends { kind: string; value: number }>(
  discount: D,
  rate: number,
  to: Currency,
): D | null {
  if (discount.kind === "percent") return discount;
  const value = convertMinor(discount.value, rate, to);
  return value === null ? null : { ...discount, value };
}

/** Whether a discount holds money (an amount off or a set price). */
export function hasMoney(discount: { kind: string }): boolean {
  return discount.kind !== "percent";
}
