import { v, type Infer } from "convex/values";

/**
 * The one list of countries a plan can be paid from, and the payment methods
 * each offers (docs/payments.md section 16). Adding a country or a method =
 * one entry here (+ its `Billing.change.methods.*` name and logo). Used by
 * the plan dialog and checked again by `billing.startCheckout`.
 *
 * Buyers never see the payment provider's name: a method is "M-Pesa" or
 * "Card", and it decides which provider channel the hosted page offers.
 */

export const PAYMENT_METHODS = ["mpesa", "card"] as const;
export const methodValidator = v.union(v.literal("mpesa"), v.literal("card"));
export type PaymentMethod = Infer<typeof methodValidator>;

/** ISO 3166-1 alpha-2 → methods, in display order. */
export const PAYMENT_COUNTRIES: Record<string, readonly PaymentMethod[]> = {
  KE: ["mpesa", "card"],
};

export function methodsFor(country: string): readonly PaymentMethod[] {
  return Object.hasOwn(PAYMENT_COUNTRIES, country) ? PAYMENT_COUNTRIES[country]! : [];
}

export function methodAllowed(country: string, method: PaymentMethod): boolean {
  return methodsFor(country).includes(method);
}

/** What each method opens at the provider: M-Pesa = mobile money only, Card = card only. */
export function channelsOf(method: PaymentMethod | undefined): string[] {
  if (method === "mpesa") return ["mobile_money"];
  if (method === "card") return ["card"];
  return ["card", "mobile_money"];
}
