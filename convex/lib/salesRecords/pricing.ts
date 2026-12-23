import { percentOff } from "../sales/discount";
import type { CodeResult } from "../discountCodes/validators";
import type { RecordOffer } from "./validators";

/**
 * Prices of a recorded sale (CLAUDE.md "Sales tracking"), pure. The
 * product's real price is never changed: a sale stores its own snapshot.
 */

/**
 * The price to prefill: the running sale's or a valid code's, whichever
 * is lower for the customer (never both), else the normal price.
 * `sale` = `saleForProduct` / `bestSaleFor`; `code` = `evaluateCode`.
 */
export function suggestedPrice(args: {
  normalPrice: number;
  sale: { price: number; percent: number } | null;
  code: CodeResult | null;
}): { price: number; offer: RecordOffer | null } {
  const { normalPrice, sale, code } = args;
  const codeApplied = code?.status === "applied" ? code : null;
  if (codeApplied && (!sale || codeApplied.price < sale.price)) {
    return { price: codeApplied.price, offer: { kind: "code", code: codeApplied.code, percent: codeApplied.percent } };
  }
  if (sale) return { price: sale.price, offer: { kind: "sale", percent: sale.percent } };
  return { price: normalPrice, offer: null };
}

/**
 * The sale's total and the discount the customer got against the normal
 * price (0 when they paid the normal price or more).
 */
export function recordTotals(args: { normalUnitPrice: number; finalUnitPrice: number; quantity: number }): {
  total: number;
  discount: number;
} {
  const total = args.finalUnitPrice * args.quantity;
  return { total, discount: Math.max(0, args.normalUnitPrice * args.quantity - total) };
}

/** The discount in percent of the normal price, for display (0 when none). */
export function discountPercent(normalUnitPrice: number, finalUnitPrice: number): number {
  return finalUnitPrice < normalUnitPrice ? percentOff(normalUnitPrice, finalUnitPrice) : 0;
}

export type RecordTotals = { count: number; items: number; revenue: number; discounts: number };

type Refundable = { quantity: number; total: number; refundedQuantity?: number; refundedAmount?: number };

/** What is left of a sale after returns: items and money (never negative). */
export function netOf(r: Refundable): { quantity: number; total: number } {
  return {
    quantity: Math.max(0, r.quantity - (r.refundedQuantity ?? 0)),
    total: Math.max(0, r.total - (r.refundedAmount ?? 0)),
  };
}

/**
 * Totals of a list, after returns: reversed sales are listed but never
 * counted, and a sale fully returned counts as no sale.
 */
export function sumRecords(
  records: readonly ({ status: "recorded" | "reversed"; discount: number } & Refundable)[],
): RecordTotals {
  const totals: RecordTotals = { count: 0, items: 0, revenue: 0, discounts: 0 };
  for (const r of records) {
    if (r.status !== "recorded") continue;
    const net = netOf(r);
    if (net.quantity === 0) continue;
    totals.count += 1;
    totals.items += net.quantity;
    totals.revenue += net.total;
    totals.discounts += r.discount;
  }
  return totals;
}

/**
 * Profit of the counted sales: what was paid minus the product's cost price
 * (`unitCost`, copied when the sale was recorded). Sales without a cost
 * price are left out and counted in `unknown`, so the figure is never
 * invented. Pure.
 */
export function profitOf(
  records: readonly ({ status: "recorded" | "reversed"; unitCost?: number } & Refundable)[],
): { profit: number; unknown: number } {
  let profit = 0;
  let unknown = 0;
  for (const r of records) {
    if (r.status !== "recorded") continue;
    const net = netOf(r);
    if (net.quantity === 0) continue;
    if (r.unitCost === undefined) unknown += 1;
    else profit += net.total - r.unitCost * net.quantity;
  }
  return { profit, unknown };
}

/** The shop's current currency first, then the others found in `records`. */
export function currenciesOf<C extends string>(records: readonly { currency: C }[], current: C): C[] {
  return [current, ...new Set(records.map((r) => r.currency).filter((c) => c !== current))];
}
