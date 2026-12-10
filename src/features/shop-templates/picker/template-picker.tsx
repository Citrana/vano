"use client"

import { CheckIcon, LockIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { cn } from "cn"
import { FREE_TEMPLATE, TEMPLATE_IDS, type TemplateId } from "../../../../convex/lib/templates/registry"
import { Badge } from "@/components/ui/badge"
import { useUpgradePlanName } from "@/features/billing/use-plan-catalog"

/**
 * The template tiles (CLAUDE.md "Shop templates"): a small drawing of each
 * template's page, its name and one line about it. The current one is
 * marked; templates the plan doesn't include show a lock (they can still
 * be tried in the draft, publishing needs the plan). Shared by the look
 * editor and onboarding; what a tap does is the caller's (`onSelect`).
 */
export function TemplatePicker({
  value,
  entitled,
  disabled = false,
  onSelect,
}: {
  value: TemplateId
  /** `allTemplates`: every template, else Classic only. */
  entitled: boolean
  disabled?: boolean
  onSelect: (id: TemplateId) => void
}) {
  const t = useTranslations("ShopTemplates")
  const plan = useUpgradePlanName("allTemplates")
  return (
    <ul aria-label={t("pickerLabel")} className="grid grid-cols-2 gap-3">
      {TEMPLATE_IDS.map((id) => {
        const selected = id === value
        const locked = !entitled && id !== FREE_TEMPLATE
        return (
          <li key={id}>
            <button
              type="button"
              aria-pressed={selected}
              disabled={disabled}
              onClick={() => onSelect(id)}
              className="group flex w-full flex-col gap-2 rounded-xl text-left focus-ring disabled:opacity-60"
            >
              <span className="relative block">
                <TemplateThumb
                  id={id}
                  className={cn(
                    "transition-[translate] duration-200 motion-reduce:transition-none",
                    selected ? "tile-selected" : "group-hover:-translate-y-0.5",
                  )}
                />
                {selected ? (
                  <Badge className="absolute top-1.5 right-1.5 gap-1">
                    <CheckIcon className="size-3" aria-hidden />
                    {t("current")}
                  </Badge>
                ) : locked ? (
                  <Badge variant="secondary" className="absolute top-1.5 right-1.5 gap-1">
                    <LockIcon className="size-3" aria-hidden />
                    {plan}
                  </Badge>
                ) : null}
              </span>
              <span className="flex flex-col gap-0.5 px-0.5">
                <span className="text-sm font-semibold">{t(`names.${id}`)}</span>
                <span className="text-xs text-muted-foreground">{t(`descriptions.${id}`)}</span>
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

/**
 * A small drawing of a template's page (not the shop's data: the live
 * preview shows that). Neutral app colours, so it reads in light and dark.
 */
export function TemplateThumb({ id, className }: { id: TemplateId; className?: string }) {
  const bar = "rounded-[2px] bg-muted-foreground/25"
  return (
    <span aria-hidden className={cn("flex aspect-[4/5] w-full flex-col overflow-hidden rounded-lg border bg-card", className)}>
      {id === "aura" ? (
        <>
          <span className="flex h-[9%] items-center justify-between border-b px-2">
            <span className={cn(bar, "h-1.5 w-8 bg-foreground/70")} />
            <span className="h-2 w-6 rounded-full bg-foreground/60" />
          </span>
          <span className="flex h-[34%] gap-1 p-2">
            <span className="flex flex-[2] flex-col justify-center gap-1 rounded-lg bg-muted-foreground/25 px-2">
              <span className="h-1.5 w-10 rounded-full bg-foreground/60" />
              <span className="h-1 w-7 rounded-full bg-foreground/30" />
              <span className="mt-0.5 h-2 w-6 rounded-[2px] bg-foreground/70" />
            </span>
            <span className="flex flex-1 flex-col gap-1">
              <span className="flex-1 rounded-lg bg-muted-foreground/20" />
              <span className="flex-1 rounded-lg bg-muted" />
            </span>
          </span>
          <span className="flex gap-1 px-2">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="h-2 flex-1 rounded-[2px] bg-muted" />
            ))}
          </span>
          <span className="mx-auto mt-2 h-1.5 w-12 rounded-full bg-foreground/60" />
          <span className="grid flex-1 grid-cols-4 gap-1.5 p-2">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="flex flex-col gap-1">
                <span className="flex-1 rounded-md bg-muted" />
                <span className="h-1 w-3/4 rounded-full bg-muted-foreground/30" />
              </span>
            ))}
          </span>
        </>
      ) : id === "metro" ? (
        <>
          <span className="flex h-[9%] items-center justify-between border-b px-2">
            <span className={cn(bar, "h-1.5 w-8 bg-foreground/70")} />
            <span className="size-2 rounded-full bg-muted-foreground/30" />
          </span>
          <span className="flex h-[8%] items-center gap-1 border-b bg-muted px-2">
            <span className={cn(bar, "h-2 w-6")} />
            <span className="h-2 flex-1 rounded-[2px] bg-card" />
            <span className="h-2 w-5 rounded-[2px] bg-foreground/70" />
          </span>
          <span className="flex h-[28%] flex-col justify-center gap-1 bg-foreground/80 px-2.5">
            <span className="h-1.5 w-12 rounded-[2px] bg-background/80" />
            <span className="h-1 w-16 rounded-[2px] bg-background/50" />
            <span className="mt-0.5 h-2 w-7 rounded-[2px] bg-background" />
          </span>
          <span className="grid grid-cols-4 gap-1 border-b px-2 py-1.5">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="h-2 rounded-[2px] bg-muted" />
            ))}
          </span>
          <span className="grid flex-1 grid-cols-3 gap-1.5 p-2">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <span key={i} className="flex flex-col overflow-hidden rounded-[3px] border">
                <span className="flex-1 bg-muted" />
                <span className="h-2 bg-card" />
              </span>
            ))}
          </span>
          <span className="h-[7%] bg-foreground/80" />
        </>
      ) : (
        <>
          <span className="m-2 mb-0 h-[22%] rounded-md bg-gradient-to-br from-muted to-muted-foreground/25" />
          <span className="flex items-center gap-1.5 px-2.5 py-2">
            <span className="-mt-4 size-6 shrink-0 rounded-full border-2 border-card bg-muted-foreground/40" />
            <span className="flex flex-col gap-1">
              <span className={cn(bar, "h-1.5 w-12 bg-foreground/60")} />
              <span className={cn(bar, "h-1 w-8")} />
            </span>
          </span>
          <span className="flex gap-1 px-2.5">
            {[0, 1, 2].map((i) => (
              <span key={i} className={cn("h-2 w-6 rounded-full", i === 0 ? "bg-foreground/70" : "bg-muted")} />
            ))}
          </span>
          <span className="grid flex-1 grid-cols-2 gap-1.5 p-2.5">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="flex flex-col gap-1 rounded-[3px] bg-muted p-1">
                <span className="flex-1 rounded-[2px] bg-card" />
                <span className="h-1.5 w-3/4 rounded-[2px] bg-muted-foreground/30" />
                <span className="h-2.5 rounded-[2px] bg-whatsapp/70" />
              </span>
            ))}
          </span>
        </>
      )}
    </span>
  )
}
