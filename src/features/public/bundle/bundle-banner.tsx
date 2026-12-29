"use client"

import { ArrowRightIcon, TagIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import Link from "next/link"

/**
 * "Bundle deals: save more", a slim link under the Promo bar on the shop's
 * home (CLAUDE.md "Bundles"). Shown only on a live page when a bundle can
 * be taken (`shop.hasBundles`).
 */
export function BundleBanner({ slug, show, mode = "live" }: { slug: string; show: boolean | undefined; mode?: string }) {
  const t = useTranslations("Public")
  if (!show || mode !== "live") return null
  return (
    <Link
      href={`/${slug}/bundles`}
      className="flex min-h-11 items-center justify-center gap-2 border-b bg-muted px-4 py-2 text-sm font-medium text-foreground hover:bg-[color-mix(in_srgb,var(--muted),var(--foreground)_5%)] focus-ring"
    >
      <TagIcon className="size-4 shrink-0" aria-hidden />
      <span className="truncate">{t("bundleBannerText")}</span>
      <ArrowRightIcon className="size-4 shrink-0" aria-hidden />
      <span className="sr-only">{t("bundleBannerAction")}</span>
    </Link>
  )
}
