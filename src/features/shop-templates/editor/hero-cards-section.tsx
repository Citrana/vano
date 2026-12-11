"use client"

import { CheckCircle2Icon, CircleDashedIcon, ImagePlusIcon, Loader2Icon, Trash2Icon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useId, useRef, useState } from "react"
import { toast } from "sonner"
import type { Id } from "../../../../convex/_generated/dataModel"
import type { Category } from "../../../../convex/lib/catalog"
import {
  HERO_BADGE_MAX,
  HERO_BUTTON_MAX,
  HERO_CARD_SLOTS,
  HERO_TITLE_MAX,
  heroCardComplete,
  type HeroCard,
  type HeroCardSlot,
} from "../../../../convex/lib/looks/heroCards"
import type { SlideTarget } from "../../../../convex/lib/looks/slides"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import type { LookEditorState } from "@/features/shop-looks/editor/use-look-editor"
import { useImageUpload } from "@/lib/use-image-upload"

/** Card photos are compressed like banner photos, keeping a cut-out's transparency. */
const CARD_MAX_DIMENSION = 1000
const MAX_SOURCE_MB = 25

type TargetValue = "all" | "sale" | `category:${Category}`

const targetValue = (target: SlideTarget): TargetValue => (target.kind === "category" ? `category:${target.category}` : target.kind)
const targetOf = (value: TargetValue): SlideTarget =>
  value === "all" || value === "sale" ? { kind: value } : { kind: "category", category: value.slice("category:".length) as Category }

const EMPTY: HeroCard = { target: { kind: "all" } }

/**
 * The "Hero cards" panel (CLAUDE.md "Shop templates"), for templates with a
 * card hero: one large card and two small ones, each a photo, a title and
 * what it opens. All three are needed to publish; a half-filled draft saves.
 */
export function HeroCardsSection({ editor, categories, disabled }: { editor: LookEditorState; categories: readonly Category[]; disabled: boolean }) {
  const t = useTranslations("ShopTemplates.heroCards")
  const cards = editor.draft.overrides.heroCards ?? {}
  const done = HERO_CARD_SLOTS.filter((slot) => heroCardComplete(cards[slot])).length

  const write = (slot: HeroCardSlot, patch: Partial<HeroCard>) =>
    editor.update((current) => {
      const all = current.overrides.heroCards ?? {}
      return { ...current, overrides: { ...current.overrides, heroCards: { ...all, [slot]: { ...(all[slot] ?? EMPTY), ...patch } } } }
    })

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-muted-foreground">{t("intro")}</p>
      <div className="rounded-lg border border-dashed p-3 text-sm" role="status">
        <p className="font-medium">{done === 3 ? t("complete") : t("progress", { done })}</p>
        {done === 3 ? null : <p className="text-muted-foreground">{t("until")}</p>}
      </div>
      <ol className="flex flex-col gap-4">
        {HERO_CARD_SLOTS.map((slot) => (
          <CardEditor
            key={slot}
            slot={slot}
            card={cards[slot] ?? EMPTY}
            url={cards[slot]?.imageId ? (editor.urls[cards[slot]!.imageId!] ?? null) : null}
            categories={categories}
            disabled={disabled}
            onUploaded={(id, url) => {
              editor.addLocalUrl(id, url)
              write(slot, { imageId: id })
            }}
            onChange={(patch) => write(slot, patch)}
          />
        ))}
      </ol>
      <p className="text-xs text-muted-foreground">{t("photoTip")}</p>
    </div>
  )
}

function CardEditor({
  slot,
  card,
  url,
  categories,
  disabled,
  onUploaded,
  onChange,
}: {
  slot: HeroCardSlot
  card: HeroCard
  url: string | null
  categories: readonly Category[]
  disabled: boolean
  onUploaded: (id: Id<"_storage">, url: string) => void
  onChange: (patch: Partial<HeroCard>) => void
}) {
  const t = useTranslations("ShopTemplates.heroCards")
  const tc = useTranslations("Categories")
  const upload = useImageUpload({ maxDimension: CARD_MAX_DIMENSION, keepTransparency: true })
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const id = useId()
  const ready = heroCardComplete(card)
  const target = targetValue(card.target)
  const options: TargetValue[] = ["all", "sale", ...categories.map((c) => `category:${c}` as const)]

  async function pick(file: File | undefined) {
    if (!file) return
    if (file.size > MAX_SOURCE_MB * 1024 * 1024) {
      toast.error(t("tooBig", { mb: MAX_SOURCE_MB }))
      if (input.current) input.current.value = ""
      return
    }
    setBusy(true)
    try {
      const imageId = await upload(file)
      onUploaded(imageId, URL.createObjectURL(file))
    } catch (error) {
      toast.error(error instanceof Error && error.message === "NOT_AN_IMAGE" ? t("notAnImage") : t("uploadFailed"))
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ""
    }
  }

  return (
    <li className="flex flex-col gap-4 rounded-xl border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{t(`slots.${slot}`)}</h3>
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          {ready ? <CheckCircle2Icon className="size-3.5 text-success" aria-hidden /> : <CircleDashedIcon className="size-3.5" aria-hidden />}
          {ready ? t("ready") : t("missing")}
        </span>
      </div>

      <div className="flex items-center gap-3">
        <div className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element -- Convex storage / blob URL
            <img src={url} alt="" className="max-h-full max-w-full object-contain" />
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => void pick(e.target.files?.[0])} />
          <Button type="button" variant="outline" disabled={disabled || busy} onClick={() => input.current?.click()}>
            {busy ? <Loader2Icon className="animate-spin" /> : <ImagePlusIcon />}
            {busy ? t("uploading") : card.imageId ? t("changePhoto") : t("addPhoto")}
          </Button>
          {card.imageId ? (
            <Button type="button" variant="ghost" size="icon" aria-label={t("removePhoto")} title={t("removePhoto")} disabled={disabled} onClick={() => onChange({ imageId: undefined })}>
              <Trash2Icon />
            </Button>
          ) : null}
        </div>
      </div>

      <TextField id={`${id}-title`} label={t("title")} required value={card.title} max={HERO_TITLE_MAX} disabled={disabled} onChange={(title) => onChange({ title })} />
      {slot === "large" ? (
        <>
          <TextField id={`${id}-badge`} label={t("badge")} hint={t("badgeHint")} value={card.badge} max={HERO_BADGE_MAX} disabled={disabled} onChange={(badge) => onChange({ badge })} />
          <TextField id={`${id}-button`} label={t("buttonLabel")} hint={t("buttonLabelHint")} value={card.buttonLabel} max={HERO_BUTTON_MAX} disabled={disabled} onChange={(buttonLabel) => onChange({ buttonLabel })} />
        </>
      ) : null}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-target`}>{t("link")}</Label>
        <NativeSelect id={`${id}-target`} value={target} disabled={disabled} onChange={(e) => onChange({ target: targetOf(e.target.value as TargetValue) })}>
          {options.map((value) => (
            <option key={value} value={value}>
              {value.startsWith("category:") ? tc(value.slice("category:".length) as Category) : t(`targets.${value as "all" | "sale"}`)}
            </option>
          ))}
        </NativeSelect>
        {target === "sale" ? <p className="text-xs text-muted-foreground">{t("saleHint")}</p> : null}
        {slot === "large" ? <p className="text-xs text-muted-foreground">{t("priceHint")}</p> : null}
      </div>
    </li>
  )
}

/** One line of text with its limit. */
function TextField({
  id,
  label,
  hint,
  value,
  max,
  required = false,
  disabled,
  onChange,
}: {
  id: string
  label: string
  hint?: string
  value: string | undefined
  max: number
  required?: boolean
  disabled: boolean
  onChange: (value: string | undefined) => void
}) {
  const t = useTranslations("ShopTemplates.heroCards")
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} required={required}>
        {label}
      </Label>
      <Input id={id} value={value ?? ""} maxLength={max} disabled={disabled} onChange={(e) => onChange(e.target.value === "" ? undefined : e.target.value)} />
      <p className="text-xs text-muted-foreground">
        {hint ? `${hint} · ` : ""}
        {t("chars", { count: (value ?? "").length, max })}
      </p>
    </div>
  )
}
