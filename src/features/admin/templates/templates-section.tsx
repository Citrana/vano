"use client"

import { useMutation, useQuery } from "convex/react"
import { useTranslations } from "next-intl"
import Link from "next/link"
import { useMemo, useState } from "react"
import { toast } from "sonner"
import { api } from "../../../../convex/_generated/api"
import { TOGGLEABLE_TEMPLATES } from "../../../../convex/lib/templates/availability"
import type { TemplateId } from "../../../../convex/lib/templates/registry"
import { PageTitle } from "@/components/shell/page-title"
import { LoadingState } from "@/components/states/states"
import { Card } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { TemplateCardPreview } from "@/features/marketing/templates/card-preview"
import { previewShopPage } from "@/features/marketing/templates/preview-model"
import { NO_FILTERS } from "@/features/public/filters/shop-filters"
import { buildShopModel } from "@/features/shop-templates/page-model"
import { useErrorMessage } from "@/lib/use-error-message"

/**
 * /admin/templates (super admins): which templates sellers can choose. A
 * switched-off template stays on the public Templates page and the demo;
 * shops already using it and pending requests are untouched.
 */
export function TemplatesSection() {
  const t = useTranslations("AdminTemplates")
  const names = useTranslations("ShopTemplates.names")
  const about = useTranslations("ShopTemplates.descriptions")
  const errorMessage = useErrorMessage()
  const data = useQuery(api.admin.templates.list, {})
  const setAvailable = useMutation(api.admin.templates.setAvailable)
  const [busy, setBusy] = useState<TemplateId | null>(null)
  const samples = useMemo(
    () => Object.fromEntries(TOGGLEABLE_TEMPLATES.map((id) => [id, buildShopModel(previewShopPage(id), NO_FILTERS)])),
    [],
  )

  if (!data) return <LoadingState />
  const enabled = data.templates.filter((x) => x.available).length

  async function toggle(id: TemplateId, available: boolean) {
    setBusy(id)
    try {
      await setAvailable({ template: id, available })
      toast.success(t(available ? "on" : "off", { name: names(id) }))
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageTitle title={t("title")} subtitle={t("intro")} />
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {data.templates.map((item) => {
          const model = samples[item.id]
          const last = item.available && enabled === 1
          const labelId = `template-${item.id}`
          return (
            <li key={item.id}>
              <Card className="flex h-full flex-col gap-3">
                <div className={item.available ? undefined : "opacity-60"}>
                  <TemplateCardPreview
                    look={model.look}
                    shop={model.shop}
                    currency={model.currency}
                    products={model.products}
                    access={model.access}
                    label={names(item.id)}
                  />
                </div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span id={labelId} className="font-semibold">{names(item.id)}</span>
                    <span className="text-xs text-muted-foreground">{about(item.id)}</span>
                  </div>
                  <Switch
                    aria-labelledby={labelId}
                    aria-describedby={`${labelId}-state`}
                    checked={item.available}
                    disabled={busy !== null || last}
                    onCheckedChange={(checked) => void toggle(item.id, checked)}
                  />
                </div>
                <div id={`${labelId}-state`} className="mt-auto flex flex-col gap-1 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">{item.available ? t("available") : t("offNote")}</span>
                  <span>{data.approximate ? t("shopsAtLeast", { count: item.shops }) : t("shops", { count: item.shops })}</span>
                  {item.pendingRequests > 0 ? (
                    <Link href="/admin/template-requests?status=pending" className="underline underline-offset-2 focus-ring">
                      {t("pending", { count: item.pendingRequests })}
                    </Link>
                  ) : null}
                  {last ? <span>{t("lastOne")}</span> : null}
                </div>
              </Card>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
