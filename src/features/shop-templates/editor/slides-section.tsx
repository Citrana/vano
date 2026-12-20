"use client"

import { ArrowDownIcon, ArrowUpIcon, ImagePlusIcon, Loader2Icon, Trash2Icon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useId, useRef, useState } from "react"
import { toast } from "sonner"
import type { Id } from "../../../../convex/_generated/dataModel"
import type { Category } from "../../../../convex/lib/catalog"
import {
  SLIDE_BUTTON_MAX,
  SLIDE_SUBTITLE_MAX,
  SLIDE_TAG_MAX,
  SLIDE_TITLE_MAX,
  type Slide,
  type SlideTarget,
} from "../../../../convex/lib/looks/slides"
import { templateDeclaration } from "../../../../convex/lib/templates/registry"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import { moveItem } from "@/features/shop-looks/editor/section-state"
import type { LookEditorState } from "@/features/shop-looks/editor/use-look-editor"
import { useImageUpload } from "@/lib/use-image-upload"

/** Slide photos are compressed like banner photos. */
const SLIDE_MAX_DIMENSION = 1600
const MAX_SOURCE_MB = 25

type TargetValue = "none" | "all" | "sale" | `category:${Category}`

function targetValue(slide: Slide): TargetValue {
  const target = slide.button?.target
  if (!target) return "none"
  return target.kind === "category" ? `category:${target.category}` : target.kind
}

function targetOf(value: TargetValue): SlideTarget | null {
  if (value === "none") return null
  if (value === "all" || value === "sale") return { kind: value }
  return { kind: "category", category: value.slice("category:".length) as Category }
}

/**
 * The "Slides" panel (CLAUDE.md "Shop templates"), for templates with a
 * slider: up to the template's `maxSlides` photos, each with an optional
 * tag, title, subtitle and a button to all products, the sale or a
 * category. One slide shows as a static banner; with none the normal
 * banner shows. Photos are uploaded like banner photos (claimed by the
 * shop on save).
 */
export function SlidesSection({ editor, categories, disabled }: { editor: LookEditorState; categories: readonly Category[]; disabled: boolean }) {
  const t = useTranslations("ShopTemplates.slides")
  const tc = useTranslations("Categories")
  const upload = useImageUpload({ maxDimension: SLIDE_MAX_DIMENSION })
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const slides = editor.draft.overrides.slides ?? []
  const max = templateDeclaration(editor.draft).maxSlides
  const write = (next: Slide[]) => editor.setOverride("slides", next.length > 0 ? next : undefined)
  const patch = (index: number, value: Partial<Slide>) => write(slides.map((s, i) => (i === index ? { ...s, ...value } : s)))

  async function add(file: File | undefined) {
    if (!file) return
    if (file.size > MAX_SOURCE_MB * 1024 * 1024) {
      toast.error(t("tooBig", { mb: MAX_SOURCE_MB }))
      if (input.current) input.current.value = ""
      return
    }
    setBusy(true)
    try {
      const imageId: Id<"_storage"> = await upload(file)
      editor.addLocalUrl(imageId, URL.createObjectURL(file))
      write([...slides, { imageId, focusX: 50, focusY: 50, button: { target: { kind: "all" } } }])
    } catch (error) {
      toast.error(error instanceof Error && error.message === "NOT_AN_IMAGE" ? t("notAnImage") : t("uploadFailed"))
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ""
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-muted-foreground">{t("intro", { max })}</p>
      {slides.length === 0 ? <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">{t("empty")}</p> : null}
      <ol className="flex flex-col gap-4">
        {slides.map((slide, index) => (
          <SlideEditor
            key={slide.imageId}
            slide={slide}
            index={index}
            count={slides.length}
            url={editor.urls[slide.imageId] ?? null}
            categories={categories}
            disabled={disabled}
            onChange={(value) => patch(index, value)}
            onMove={(to) => write(moveItem(slides, index, to))}
            onRemove={() => write(slides.filter((_, i) => i !== index))}
            labelFor={(value) => (value.startsWith("category:") ? tc(value.slice("category:".length) as Category) : t(`targets.${value as "none" | "all" | "sale"}`))}
          />
        ))}
      </ol>
      <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => void add(e.target.files?.[0])} />
      <Button
        type="button"
        variant="outline"
        className="w-fit"
        disabled={disabled || busy || slides.length >= max}
        onClick={() => input.current?.click()}
      >
        {busy ? <Loader2Icon className="animate-spin" /> : <ImagePlusIcon />}
        {busy ? t("uploading") : t("add")}
      </Button>
      {slides.length >= max ? <p className="text-xs text-muted-foreground">{t("full", { max })}</p> : null}
      <p className="text-xs text-muted-foreground">{t("photoTip")}</p>
    </div>
  )
}

function SlideEditor({
  slide,
  index,
  count,
  url,
  categories,
  disabled,
  onChange,
  onMove,
  onRemove,
  labelFor,
}: {
  slide: Slide
  index: number
  count: number
  url: string | null
  categories: readonly Category[]
  disabled: boolean
  onChange: (value: Partial<Slide>) => void
  onMove: (to: number) => void
  onRemove: () => void
  labelFor: (value: TargetValue) => string
}) {
  const t = useTranslations("ShopTemplates.slides")
  const id = useId()
  const target = targetValue(slide)
  const options: TargetValue[] = ["none", "all", "sale", ...categories.map((c) => `category:${c}` as const)]

  return (
    <li className="flex flex-col gap-4 rounded-xl border p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{t("slide", { index: index + 1 })}</h3>
        <div className="flex items-center gap-1">
          <Button type="button" variant="ghost" size="icon" aria-label={t("moveUp")} title={t("moveUp")} disabled={disabled || index === 0} onClick={() => onMove(index - 1)}>
            <ArrowUpIcon />
          </Button>
          <Button type="button" variant="ghost" size="icon" aria-label={t("moveDown")} title={t("moveDown")} disabled={disabled || index === count - 1} onClick={() => onMove(index + 1)}>
            <ArrowDownIcon />
          </Button>
          <Button type="button" variant="ghost" size="icon" aria-label={t("remove")} title={t("remove")} disabled={disabled} onClick={onRemove}>
            <Trash2Icon />
          </Button>
        </div>
      </div>

      <div className="relative aspect-[16/7] overflow-hidden rounded-lg bg-muted">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element -- Convex storage / blob URL
          <img src={url} alt="" className="size-full object-cover" style={{ objectPosition: `${slide.focusX}% ${slide.focusY}%` }} />
        ) : null}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-fx`}>{t("focusX")}</Label>
          <input
            id={`${id}-fx`}
            type="range"
            min={0}
            max={100}
            value={slide.focusX}
            disabled={disabled}
            onChange={(e) => onChange({ focusX: Number(e.target.value) })}
            className="min-h-11 accent-[var(--primary)]"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-fy`}>{t("focusY")}</Label>
          <input
            id={`${id}-fy`}
            type="range"
            min={0}
            max={100}
            value={slide.focusY}
            disabled={disabled}
            onChange={(e) => onChange({ focusY: Number(e.target.value) })}
            className="min-h-11 accent-[var(--primary)]"
          />
        </div>
      </div>

      <TextField id={`${id}-tag`} label={t("tag")} hint={t("tagHint")} value={slide.tag} max={SLIDE_TAG_MAX} disabled={disabled} onChange={(tag) => onChange({ tag })} />
      <TextField id={`${id}-title`} label={t("title")} value={slide.title} max={SLIDE_TITLE_MAX} disabled={disabled} onChange={(title) => onChange({ title })} />
      <TextField id={`${id}-subtitle`} label={t("subtitle")} value={slide.subtitle} max={SLIDE_SUBTITLE_MAX} disabled={disabled} onChange={(subtitle) => onChange({ subtitle })} />

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-target`}>{t("button")}</Label>
        <NativeSelect
          id={`${id}-target`}
          value={target}
          disabled={disabled}
          onChange={(e) => {
            const next = targetOf(e.target.value as TargetValue)
            onChange({ button: next ? { target: next, label: slide.button?.label } : undefined })
          }}
        >
          {options.map((value) => (
            <option key={value} value={value}>
              {labelFor(value)}
            </option>
          ))}
        </NativeSelect>
        {target === "sale" ? <p className="text-xs text-muted-foreground">{t("saleHint")}</p> : null}
      </div>
      {slide.button ? (
        <TextField
          id={`${id}-label`}
          label={t("buttonLabel")}
          hint={t("buttonLabelHint")}
          value={slide.button.label}
          max={SLIDE_BUTTON_MAX}
          disabled={disabled}
          onChange={(label) => onChange({ button: { target: slide.button!.target, label } })}
        />
      ) : null}
    </li>
  )
}

/** One optional line of text with its limit. */
function TextField({
  id,
  label,
  hint,
  value,
  max,
  disabled,
  onChange,
}: {
  id: string
  label: string
  hint?: string
  value: string | undefined
  max: number
  disabled: boolean
  onChange: (value: string | undefined) => void
}) {
  const t = useTranslations("ShopTemplates.slides")
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} value={value ?? ""} maxLength={max} disabled={disabled} onChange={(e) => onChange(e.target.value === "" ? undefined : e.target.value)} />
      <p className="text-xs text-muted-foreground">{hint ? `${hint} · ` : ""}{t("chars", { count: (value ?? "").length, max })}</p>
    </div>
  )
}
