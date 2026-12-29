"use client"

import { CheckIcon, LockIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useId, useMemo } from "react"
import { cn } from "cn"
import { canUseTemplate, FREE_TEMPLATE, TEMPLATE_IDS, type TemplateId } from "../../../../convex/lib/templates/registry"
import { Badge } from "@/components/ui/badge"
import { useUpgradePlanName } from "@/features/billing/use-plan-catalog"
import { TemplateCardPreview } from "@/features/marketing/templates/card-preview"
import { previewShopPage } from "@/features/marketing/templates/preview-model"
import { NO_FILTERS } from "@/features/public/filters/shop-filters"
import { buildShopModel } from "../page-model"

/**
 * The template tiles (CLAUDE.md "Shop templates"): each template's own home
 * page on its sample shop, its name and one line about it. The current one is
 * marked; templates the plan doesn't include show a lock (they can still
 * be tried in the draft, publishing needs the plan). Shared by the look
 * editor and onboarding; what a tap does is the caller's (`onSelect`).
 */
export function TemplatePicker({
  value,
  entitled,
  live = FREE_TEMPLATE,
  disabled = false,
  available,
  onSelect,
}: {
  value: TemplateId
  /** `allTemplates`: every template, else Classic only. */
  entitled: boolean
  /** The shop's live template: kept on any plan, so never locked. */
  live?: TemplateId
  disabled?: boolean
  /** The templates the shop can choose (the admin can switch some off); missing = all. */
  available?: readonly TemplateId[]
  onSelect: (id: TemplateId) => void
}) {
  const t = useTranslations("ShopTemplates")
  const plan = useUpgradePlanName("allTemplates")
  const ids = useId()
  const samples = useMemo(() => TEMPLATE_IDS.map((id) => ({ id, model: buildShopModel(previewShopPage(id), NO_FILTERS) })), [])
  return (
    <div className="flex flex-col gap-2">
    <ul aria-label={t("pickerLabel")} className="grid grid-cols-2 gap-3">
      {samples.filter(({ id }) => id === value || id === live || !available || available.includes(id)).map(({ id, model }) => {
        const selected = id === value
        const locked = !canUseTemplate(entitled, live, id)
        const name = `${ids}-${id}`
        return (
          <li key={id} className={cn("group relative flex flex-col gap-2", disabled && "opacity-60")}>
            <span className="relative block">
              {/* A picture of the page: the button below covers it (a page can't sit inside a button). */}
              <span
                aria-hidden
                className={cn(
                  "block rounded-lg transition-[translate] duration-200 motion-reduce:transition-none",
                  selected ? "tile-selected" : "group-hover:-translate-y-0.5",
                )}
              >
                <TemplateCardPreview
                  look={model.look}
                  shop={model.shop}
                  currency={model.currency}
                  products={model.products}
                  access={model.access}
                  label=""
                />
              </span>
              {selected ? (
                <Badge id={`${name}-state`} className="absolute top-1.5 right-1.5 gap-1">
                  <CheckIcon className="size-3" aria-hidden />
                  {t("current")}
                </Badge>
              ) : locked ? (
                <Badge id={`${name}-state`} variant="secondary" className="absolute top-1.5 right-1.5 gap-1">
                  <LockIcon className="size-3" aria-hidden />
                  {plan}
                </Badge>
              ) : null}
            </span>
            <span className="flex flex-col gap-0.5 px-0.5">
              <span id={name} className="text-sm font-semibold">
                {t(`names.${id}`)}
              </span>
              <span id={`${name}-about`} className="text-xs text-muted-foreground">
                {t(`descriptions.${id}`)}
              </span>
            </span>
            <button
              type="button"
              aria-pressed={selected}
              aria-labelledby={name}
              aria-describedby={cn(`${name}-about`, (selected || locked) && `${name}-state`)}
              disabled={disabled}
              onClick={() => onSelect(id)}
              className="absolute inset-0 z-10 cursor-pointer rounded-xl focus-ring disabled:cursor-default"
            />
          </li>
        )
      })}
    </ul>
      <p className="text-xs text-muted-foreground">{t("sampleTiles")}</p>
    </div>
  )
}
