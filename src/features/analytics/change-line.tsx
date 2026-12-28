"use client"

import { ArrowDownIcon, ArrowUpIcon, MinusIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import type { Change } from "../../../convex/lib/salesRecords/report"

/**
 * "▲ Up 20%" against the previous period: an arrow and words, never colour
 * alone. `change` null = nothing to compare (before the plan's history, or no
 * earlier period): a dash with an explanation for screen readers.
 */
export function ChangeLine({ change, hint }: { change: Change | null; hint?: string }) {
  const t = useTranslations("Analytics.change")
  if (change === null) {
    return (
      <span className="flex items-center gap-1 text-muted-foreground" title={hint ?? t("unavailableHint")}>
        <MinusIcon className="size-3.5 shrink-0" aria-hidden />
        <span aria-hidden>{t("unavailable")}</span>
        <span className="sr-only">{hint ?? t("unavailableHint")}</span>
      </span>
    )
  }
  const Icon = change.direction === "up" ? ArrowUpIcon : change.direction === "down" ? ArrowDownIcon : MinusIcon
  const text =
    change.direction === "same"
      ? t("same")
      : change.percent === null
        ? t("new")
        : t(change.direction, { percent: change.percent })
  return (
    <span className="flex items-center gap-1 text-muted-foreground">
      <Icon className="size-3.5 shrink-0" aria-hidden />
      <span className="truncate">{text}</span>
    </span>
  )
}
