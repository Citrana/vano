import type { Doc } from "../_generated/dataModel";
import { PERIOD_DAYS } from "./plans";
import type { PurchaseTerms } from "./subscriptions";

/**
 * What a payment bought, read from the row itself (never from today's plan
 * config), so a later change of prices or discounts cannot alter a purchase
 * that was already priced. Rows from before multi-month plans: 30 days for
 * what was charged plus the credit.
 */
export function purchaseTermsOf(
  payment: Pick<Doc<"payments">, "periodDays" | "amountMinor" | "creditMinor" | "listMinor" | "discountPercent">,
): PurchaseTerms {
  return {
    days: payment.periodDays ?? PERIOD_DAYS,
    totalMinor: payment.amountMinor + (payment.creditMinor ?? 0),
  };
}
