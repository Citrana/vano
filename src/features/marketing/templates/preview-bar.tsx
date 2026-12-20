import { ArrowLeftIcon } from "lucide-react"
import { getTranslations } from "next-intl/server"
import Link from "next/link"
import type { TemplateId } from "../../../../convex/lib/templates/registry"
import { OpenShopCta } from "@/features/marketing/shared/open-shop-cta"

/**
 * The strip above a template preview: back to the list, what is being shown
 * ("Preview" with sample data) and "Create your shop". It scrolls away, so
 * it never covers the template's own sticky bars.
 */
export async function PreviewBar({ template }: { template: TemplateId }) {
  const t = await getTranslations("TemplatesPage")
  const tt = await getTranslations("ShopTemplates")
  return (
    <div className="border-b bg-blush text-plum">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2">
        <Link href="/templates" className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-sm font-semibold focus-ring">
          <ArrowLeftIcon className="size-4" aria-hidden />
          {t("back")}
        </Link>
        <OpenShopCta compact label={t("create")} />
        <p className="w-full text-sm">{t("previewNote", { name: tt(`names.${template}`) })}</p>
      </div>
    </div>
  )
}
