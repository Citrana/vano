import { PIECES_MAX } from "../../../convex/lib/stock"
import { addProblem } from "../../../convex/lib/stockPage"

/** Digits only: the quantity box never holds anything else. */
export function cleanQuantity(text: string): string {
  return text.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, String(PIECES_MAX).length)
}

/** The typed quantity as a number, NaN when empty. */
export function quantityOf(text: string): number {
  return text.trim() === "" ? Number.NaN : Number(text)
}

/** "Now 2, after adding 5: 7": null until the quantity is valid for this stock. `now` is null for a product with no count yet. */
export function addPreview(current: number | null, quantity: number): { now: number | null; total: number } | null {
  if (addProblem(quantity, current ?? 0) !== null) return null
  return { now: current, total: (current ?? 0) + quantity }
}

/** The − / + buttons: stay within 1 and what still fits under PIECES_MAX. */
export function stepQuantity(text: string, delta: 1 | -1, current: number | null): string {
  const max = Math.max(1, PIECES_MAX - (current ?? 0))
  const value = quantityOf(text)
  const base = Number.isInteger(value) ? value : 0
  return String(Math.min(max, Math.max(1, base + delta)))
}

export const NOTE_CHIPS = ["delivery", "returned", "correction"] as const
