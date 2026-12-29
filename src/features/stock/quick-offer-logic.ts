import type { Id } from "../../../convex/_generated/dataModel"
import { saleNameProblem, saleScheduleProblem } from "../../../convex/lib/sales/rules"
import type { DiscountKind } from "../../../convex/lib/sales/validators"
import { toDiscount } from "../sales/schemas"
import type { SaleSubmit } from "../sales/sale-editor"

/**
 * The quick "Put on sale" offer on the Stock page. Pure: it only builds the
 * input of the existing `sales.create`; every discount and schedule rule is
 * the Offers one (`toDiscount`, `saleScheduleProblem`).
 */

export const QUICK_DAYS = [7, 14, 30] as const
const DAY_MS = 86_400_000

/** One product can have a set price; several can't (their prices differ). */
export function quickKinds(count: number): readonly DiscountKind[] {
  return count === 1 ? ["percent", "price", "amount"] : ["percent", "amount"]
}

export function buildQuickOffer(input: {
  name: string
  kind: DiscountKind
  value: string
  days: number
  productIds: readonly string[]
  now: number
}): SaleSubmit | null {
  const discount = toDiscount({ discountKind: input.kind, discountValue: input.value })
  if (discount === null || input.productIds.length === 0) return null
  if (saleNameProblem(input.name) !== null) return null
  const endsAt = input.now + input.days * DAY_MS
  if (saleScheduleProblem({ endsAt }, input.now) !== null) return null
  return {
    name: input.name.trim(),
    discount,
    target: { kind: "products", productIds: input.productIds as Id<"products">[] },
    endsAt,
    display: { countdown: true, badge: true, label: false },
    steepConfirmed: false,
  }
}
