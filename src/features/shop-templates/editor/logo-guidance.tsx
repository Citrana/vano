"use client"

import { CheckIcon, ImageIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import Link from "next/link"
import { buttonVariants } from "@/components/ui/button"

/**
 * The Profile panel for a logo-style template (CLAUDE.md "Shop
 * templates"): the shop's one image is shown as a logo (uncropped, no
 * frame), so there are no photo options here, only how to get a good
 * logo and where to change it (Shop settings). The profile photo options
 * stay saved for templates that use them.
 */
export function LogoGuidance({ shop }: { shop: { name: string; logoUrl: string | null } }) {
  const t = useTranslations("ShopTemplates.logo")
  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-muted-foreground">{t("intro")}</p>
      <div className="flex min-h-28 items-center justify-center rounded-lg border bg-[repeating-conic-gradient(var(--muted)_0%_25%,var(--background)_0%_50%)] bg-[length:16px_16px] p-4">
        {shop.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- Convex storage URL
          <img src={shop.logoUrl} alt={t("current", { shop: shop.name })} className="h-14 w-auto max-w-56 object-contain" />
        ) : (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <ImageIcon className="size-4" aria-hidden />
            {t("none")}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">{t("tipsTitle")}</h3>
        <ul className="flex flex-col gap-2 text-sm">
          {(["tipTransparent", "tipWide", "tipSize", "tipNoImage"] as const).map((key) => (
            <li key={key} className="flex items-start gap-2">
              <CheckIcon className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
              {t(key)}
            </li>
          ))}
        </ul>
      </div>
      <Link href="/dashboard/settings/shop" className={buttonVariants({ variant: "outline", className: "w-fit" })}>
        {shop.logoUrl ? t("change") : t("add")}
      </Link>
    </div>
  )
}
