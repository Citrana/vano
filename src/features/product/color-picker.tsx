"use client"

import { useTranslations } from "next-intl"
import { COLOR_KEYS, colorBackground, type ColorKey } from "../../../convex/lib/colors"
import { cn } from "cn"

/**
 * Colour field of the product form: the fixed list of named swatches
 * (`convex/lib/colors.ts`), pick one or more. Optional. The swatch is the
 * colour itself (data, not a theme colour); the selected state is an ink
 * ring plus a check, never colour alone.
 */
export function ColorPicker({
  value,
  onChange,
  error,
}: {
  value: string[]
  onChange: (value: string[]) => void
  error?: string
}) {
  const t = useTranslations("ProductForm")
  const tc = useTranslations("Colors")
  const toggle = (key: ColorKey) => onChange(value.includes(key) ? value.filter((k) => k !== key) : [...value, key])
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-sm font-medium">{t("colors")}</legend>
      <p className="text-xs text-muted-foreground">{t("colorsHint")}</p>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
        {COLOR_KEYS.map((key) => {
          const selected = value.includes(key)
          return (
            <li key={key}>
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => toggle(key)}
                className={cn(
                  "flex min-h-11 w-full items-center gap-2 rounded-md border px-2 py-1.5 text-left text-xs font-medium transition-colors focus-ring",
                  selected ? "border-foreground bg-muted ring-1 ring-foreground" : "hover:bg-muted/60",
                )}
              >
                <span
                  aria-hidden
                  className="flex size-6 shrink-0 items-center justify-center rounded-full ring-1 ring-foreground/20"
                  style={{ background: colorBackground(key) ?? undefined }}
                >
                  {selected ? <span className="size-2 rounded-full bg-background ring-1 ring-foreground" /> : null}
                </span>
                <span className="truncate">{tc(key)}</span>
              </button>
            </li>
          )
        })}
      </ul>
      <p className="text-xs text-muted-foreground" aria-live="polite">
        {value.length === 0 ? t("colorsNone") : t("colorsCount", { count: value.length })}
      </p>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </fieldset>
  )
}
