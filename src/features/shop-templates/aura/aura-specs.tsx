"use client"

import { useTranslations } from "next-intl"
import { cn } from "cn"
import type { Highlight } from "../../../../convex/lib/looks/highlights"
import { HIGHLIGHT_ICON } from "../highlight-icons"
import { AURA_COLUMN, AURA_GUTTER } from "./aura-chrome"
import { AuraHeading } from "./aura-skin"

/** The original's three accents: card tint, border and icon square. */
const TONES = [
  { card: "border-aura-spec-1/20 bg-aura-spec-1/6", icon: "bg-aura-spec-1" },
  { card: "border-aura-spec-2/20 bg-aura-spec-2/6", icon: "bg-aura-spec-2" },
  { card: "border-aura-spec-3/20 bg-aura-spec-3/6", icon: "bg-aura-spec-3" },
]

/**
 * The seller's highlights as the original's "Our Specifications" cards: a
 * tinted box each, its icon in a square on the top edge. Hidden when empty.
 */
export function AuraSpecs({ highlights }: { highlights: readonly Highlight[] }) {
  const t = useTranslations("TemplateShop.aura")
  if (highlights.length === 0) return null
  return (
    <section className={cn(AURA_GUTTER, "py-10")}>
      <div className={cn(AURA_COLUMN, "max-w-6xl text-center")}>
        <AuraHeading>{t("specs")}</AuraHeading>
        <ul
          className={cn(
            "mt-14 grid grid-cols-1 gap-x-7 gap-y-10 @min-[48rem]/shop:grid-cols-2",
            highlights.length === 4 ? "@min-[64rem]/shop:grid-cols-4" : "@min-[64rem]/shop:grid-cols-3",
          )}
        >
          {highlights.map((item, i) => {
            const Icon = HIGHLIGHT_ICON[item.icon]
            const tone = TONES[i % TONES.length]
            return (
              <li key={i} className={cn("group relative flex min-h-44 flex-col items-center justify-center rounded-lg border px-8 py-8", tone.card)}>
                <h3 className="font-medium text-slate-800">{item.title}</h3>
                {item.text ? <p className="mt-3 text-sm text-slate-600">{item.text}</p> : null}
                <span aria-hidden className={cn("absolute -top-5 flex size-10 items-center justify-center rounded-md text-white motion-safe:transition motion-safe:group-hover:scale-105", tone.icon)}>
                  <Icon className="size-5" />
                </span>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
