"use client"

import { TagIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import Link from "next/link"
import { cn } from "cn"
import { useShopOrder } from "../order-context"

/** What a product knows about the live bundle covering it (`public.*`, `bundle`). */
export type BundleBadgeData = { id: string; quantity: number; price: number }

/**
 * The short "Bundle deal" badge under a product's price (CLAUDE.md
 * "Bundles"). It opens that bundle on the shop's Bundles page. It sits
 * beside the card's one corner badge, so a card still shows a single
 * badge. Nothing outside a live shop page (`ShopOrderProvider`), in
 * previews or the demo.
 */
export function BundleBadge({ bundle, className }: { bundle: BundleBadgeData | null | undefined; className?: string }) {
  const t = useTranslations("Public")
  const order = useShopOrder()
  if (!bundle || !order || order.preview || order.demo) return null
  return (
    <Link
      href={`/${order.slug}/bundles?bundle=${bundle.id}`}
      className={cn(
        "relative z-10 inline-flex min-h-7 items-center gap-1 rounded-sm border border-[var(--chip,var(--foreground))] bg-card px-2 text-[11px] leading-5 font-semibold text-foreground focus-ring",
        className,
      )}
    >
      <TagIcon className="size-3" aria-hidden />
      {t("bundleBadge")}
    </Link>
  )
}
