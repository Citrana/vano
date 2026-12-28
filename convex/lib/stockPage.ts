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
