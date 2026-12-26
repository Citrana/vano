import { redirect } from "next/navigation"

/** The Promotions menu item opens its first tab. */
export default function PromotionsIndex() {
  redirect("/dashboard/promotions/offers")
}
