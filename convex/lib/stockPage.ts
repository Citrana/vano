import { FEW_LEFT_MAX, PIECES_MAX } from "./stock";

/**
 * Rules of the seller's Stock page (CLAUDE.md "Stock"). Pure: the server
 * and the page use the same ones. The count itself lives in
 * `products.pieces` (lib/stock.ts, written only by lib/productStock.ts).
 */

export const STOCK_STATUSES = ["available", "runningLow", "soldOut", "noCount"] as const;
export type StockStatus = (typeof STOCK_STATUSES)[number];

export const LOW_AT_MAX = 999;
export const REASON_MAX = 120;
export const NOTE_MAX = 120;

/** The "Running low" level of a product (default: FEW_LEFT_MAX). */
export function lowLevel(product: { lowStockAt?: number }): number {
  return product.lowStockAt ?? FEW_LEFT_MAX;
}

/** The one status a row shows; a product with no count yet is "noCount" (never in totals). */
export function stockStatus(product: { pieces?: number; lowStockAt?: number }): StockStatus {
  if (product.pieces === undefined) return "noCount";
  if (product.pieces <= 0) return "soldOut";
  return product.pieces <= lowLevel(product) ? "runningLow" : "available";
}

/** "Left of X": the starting stock plus everything added since = what is left + what was sold. */
export function leftOf(pieces: number, soldPieces: number | undefined): number {
  return pieces + (soldPieces ?? 0);
}

/** Share of the stock still left, 0–100 (for the thin progress bar). */
export function leftPercent(left: number, total: number): number {
  if (total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((left / total) * 100)));
}

/** "Running low at": a whole number, 0 to LOW_AT_MAX. */
export function lowAtProblem(value: number): "range" | null {
  return Number.isInteger(value) && value >= 0 && value <= LOW_AT_MAX ? null : "range";
}

/** Add stock: a whole number of at least 1, and the new count stays within PIECES_MAX. */
export function addProblem(quantity: number, current: number | undefined): "range" | null {
  if (!Number.isInteger(quantity) || quantity < 1) return "range";
  return (current ?? 0) + quantity > PIECES_MAX ? "range" : null;
}

/** An adjustment sets the correct count: never below zero. */
export function adjustProblem(count: number): "range" | null {
  return Number.isInteger(count) && count >= 0 && count <= PIECES_MAX ? null : "range";
}

/** A short text (reason / note), trimmed; null when empty. */
export function cleanShortText(text: string | undefined): string | null {
  const trimmed = (text ?? "").trim().replace(/\s+/g, " ");
  return trimmed === "" ? null : trimmed;
}

export function shortTextProblem(text: string | null): "long" | null {
  return text !== null && text.length > REASON_MAX ? "long" : null;
}

type Counted = { pieces?: number; price: number };

/** Units left and their value at selling prices, over the products that have a count. */
export function stockTotals(products: readonly Counted[]): { units: number; value: number } {
  let units = 0;
  let value = 0;
  for (const p of products) {
    if (p.pieces === undefined) continue;
    units += p.pieces;
    value += p.pieces * p.price;
  }
  return { units, value };
}

/**
 * "Not selling" (CLAUDE.md "Stock"): a product still in stock (or with no
 * count yet, never a sold-out one) whose last sale, or else its arrival in
 * the shop, is at least 30 days ago. The age chips are cumulative bands.
 */
export const NOT_SELLING_BANDS = [
  { key: "30d", minDays: 30 },
  { key: "60d", minDays: 60 },
  { key: "3m", minDays: 90 },
  { key: "6m", minDays: 180 },
  { key: "1y", minDays: 365 },
] as const;
export type AgeKey = (typeof NOT_SELLING_BANDS)[number]["key"];
export const AGE_KEYS = NOT_SELLING_BANDS.map((b) => b.key) as readonly AgeKey[];
export const NOT_SELLING_MIN_DAYS = NOT_SELLING_BANDS[0].minDays;

const DAY_MS = 86_400_000;

function wholeDays(from: number, now: number): number {
  return Math.max(0, Math.floor((now - from) / DAY_MS));
}

/** Days since the last sale; if it never sold, since the product was added. */
export function ageDays(product: { lastSoldAt?: number }, addedAt: number, now: number): number {
  return wholeDays(product.lastSoldAt ?? addedAt, now);
}

/** Days since the product was added ("In shop for"). */
export function inShopDays(addedAt: number, now: number): number {
  return wholeDays(addedAt, now);
}

export function isNotSelling(status: StockStatus, age: number): boolean {
  return status !== "soldOut" && age >= NOT_SELLING_MIN_DAYS;
}

/** The smallest age (days) of a chip, or 0 for an unknown / empty key. */
export function ageMinDays(key: string): number {
  return NOT_SELLING_BANDS.find((b) => b.key === key)?.minDays ?? 0;
}

/** Cumulative counts per chip: "60 days +" includes everything in "3 months +". */
export function bandCounts(ages: readonly number[]): Record<AgeKey, number> {
  const counts = { "30d": 0, "60d": 0, "3m": 0, "6m": 0, "1y": 0 } as Record<AgeKey, number>;
  for (const age of ages) for (const b of NOT_SELLING_BANDS) if (age >= b.minDays) counts[b.key] += 1;
  return counts;
}

/** Products and the stock value (selling prices) tied up in them; products with no count aren't totalled. */
export function tiedUp(products: readonly Counted[]): { count: number; value: number } {
  return { count: products.length, value: stockTotals(products).value };
}
