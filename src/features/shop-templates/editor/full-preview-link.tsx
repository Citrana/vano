"use client"

import { ArrowUpRightIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import type { TemplateId } from "../../../../convex/lib/templates/registry"

/** The template's public preview on its sample shop (`/templates/<id>`), in a new tab so the editor stays open. */
export function FullPreviewLink({ template }: { template: TemplateId }) {
  const t = useTranslations("ShopTemplates")
  const ta = useTranslations("Public.about")
  return (
    <a
      href={`/templates/${template}`}
      target="_blank"
      rel="noopener"
      className="inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-sm font-semibold underline underline-offset-4 focus-ring"
    >
      {t("fullPreview")}
      <ArrowUpRightIcon className="size-4" aria-hidden />
      <span className="sr-only">{ta("opensNewTab")}</span>
    </a>
  )
}
