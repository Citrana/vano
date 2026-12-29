"use client"

import { ArrowRightIcon, InfoIcon, TagIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { Suspense } from "react"

/**
 * "Bundle deals: save more", a slim link under the Promo bar on the shop's
 * home (CLAUDE.md "Bundles"). Shown only on a live page when a bundle can
 * be taken (`shop.hasBundles`). A link to a bundle that has ended lands here
 * (`?bundleEnded=1`) and gets a small note above it.
 */
export function BundleBanner(props: { slug: string; show: boolean | undefined; mode?: string }) {
  return (
    <Suspense fallback={null}>
      <Inner {...props} />
    </Suspense>
  )
}

function Inner({ slug, show, mode = "live" }: { slug: string; show: boolean | undefined; mode?: string }) {
  const t = useTranslations("Public")
  const ended = useSearchParams().get("bundleEnded") === "1"
  if (mode !== "live" || (!show && !ended)) return null
  return (
    <>
      {ended ? (
        <p role="status" className="flex min-h-11 items-center justify-center gap-2 border-b bg-muted px-4 py-2 text-sm text-muted-foreground">
          <InfoIcon className="size-4 shrink-0" aria-hidden />
          {t("bundleEnded")}
        </p>
      ) : null}
      {show ? (
        <Link
          href={`/${slug}/bundles`}
          className="flex min-h-11 items-center justify-center gap-2 border-b bg-muted px-4 py-2 text-sm font-medium text-foreground hover:bg-[color-mix(in_srgb,var(--muted),var(--foreground)_5%)] focus-ring"
        >
          <TagIcon className="size-4 shrink-0" aria-hidden />
          <span className="truncate">{t("bundleBannerText")}</span>
          <ArrowRightIcon className="size-4 shrink-0" aria-hidden />
          <span className="sr-only">{t("bundleBannerAction")}</span>
        </Link>
      ) : null}
    </>
  )
}
