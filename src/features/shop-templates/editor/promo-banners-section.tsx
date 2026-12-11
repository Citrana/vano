"use client"

import { ChevronDownIcon, ImagePlusIcon, Loader2Icon, RotateCcwIcon, Trash2Icon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useId, useRef, useState } from "react"
import { toast } from "sonner"
import { cn } from "cn"
import type { Id } from "../../../../convex/_generated/dataModel"
import type { Category } from "../../../../convex/lib/catalog"
import {
  isTileSlot,
  PROMO_BANNER_TITLE_MAX,
  PROMO_CARD_SLOTS,
  PROMO_PAIR_SLOTS,
  PROMO_TILE_SLOTS,
  type PromoBanner,
  type PromoBannerSlot,
} from "../../../../convex/lib/looks/promoBanners"
import type { SlideTarget } from "../../../../convex/lib/looks/slides"
import { templateDeclaration, type HomeCardGroup } from "../../../../convex/lib/templates/registry"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import type { LookEditorState } from "@/features/shop-looks/editor/use-look-editor"
import { useImageUpload } from "@/lib/use-image-upload"

/** Card photos are compressed like slide photos. */
const MAX_DIMENSION = 1600
const MAX_SOURCE_MB = 25

/** The cards in the order of the page; a template draws the groups its declaration lists (`homeCards`). */
const GROUPS: { key: HomeCardGroup; slots: readonly PromoBannerSlot[] }[] = [
  { key: "tiles", slots: PROMO_TILE_SLOTS },
  { key: "mosaic", slots: ["square", ...PROMO_CARD_SLOTS, "wide"] },
  { key: "pair", slots: PROMO_PAIR_SLOTS },
]

type TargetValue = "auto" | "all" | "sale" | `category:${Category}`

const targetValue = (target: SlideTarget | undefined): TargetValue =>
  !target ? "auto" : target.kind === "category" ? `category:${target.category}` : target.kind

const targetOf = (value: TargetValue): SlideTarget | undefined =>
  value === "auto" ? undefined : value === "all" || value === "sale" ? { kind: value } : { kind: "category", category: value.slice("category:".length) as Category }

/**
 * The "Home cards" panel (CLAUDE.md "Shop templates"): the three category
 * tiles and the four cards of the mosaic, each with a photo, a title and a
 * link inside the shop. What a tile leaves empty stays automatic; a small
 * card without a photo shows a product; a banner without a photo isn't
 * shown. Photos are claimed by the shop on save, like slides.
 */
export function PromoBannersSection({ editor, categories, disabled }: { editor: LookEditorState; categories: readonly Category[]; disabled: boolean }) {
  const t = useTranslations("ShopTemplates.promoBanners")
  const banners = editor.draft.overrides.promoBanners ?? {}
  const wanted = templateDeclaration(editor.draft).homeCards ?? []

  const write = (slot: PromoBannerSlot, banner: PromoBanner | undefined) =>
    editor.update((current) => {
      const next = { ...current.overrides.promoBanners }
      // A tile that sets nothing is automatic again.
      if (banner && (banner.imageId || banner.title || banner.target)) next[slot] = banner
      else delete next[slot]
      const overrides = { ...current.overrides }
      if (Object.keys(next).length > 0) overrides.promoBanners = next
      else delete overrides.promoBanners
      return { ...current, overrides }
    })

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-muted-foreground">{t("intro")}</p>
      {GROUPS.filter((group) => wanted.includes(group.key)).map((group) => (
        <section key={group.key} className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">{t(`groups.${group.key}`)}</h3>
          <p className="text-xs text-muted-foreground">{t(`groups.${group.key}Hint`)}</p>
          {group.slots.map((slot) => (
            <CardEditor
              key={slot}
              slot={slot}
              editor={editor}
              banner={banners[slot]}
              categories={categories}
              disabled={disabled}
              onChange={(banner) => write(slot, banner)}
            />
          ))}
        </section>
      ))}
      <p className="text-xs text-muted-foreground">{t("photoTip")}</p>
    </div>
  )
}

function CardEditor({
  slot,
  editor,
  banner,
  categories,
  disabled,
  onChange,
}: {
  slot: PromoBannerSlot
  editor: LookEditorState
  banner: PromoBanner | undefined
  categories: readonly Category[]
  disabled: boolean
  onChange: (banner: PromoBanner | undefined) => void
}) {
  const t = useTranslations("ShopTemplates.promoBanners")
  const tc = useTranslations("Categories")
  const id = useId()
  const upload = useImageUpload({ maxDimension: MAX_DIMENSION })
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const tile = isTileSlot(slot)
  const smallCard = (PROMO_CARD_SLOTS as readonly PromoBannerSlot[]).includes(slot)
  const url = banner?.imageId ? (editor.urls[banner.imageId] ?? null) : null
  const options: TargetValue[] = [...(tile ? (["auto"] as const) : []), "all", "sale", ...categories.map((c) => `category:${c}` as const)]
  const current: PromoBanner = banner ?? { focusX: 50, focusY: 50 }
  const status = banner ? "custom" : tile ? "automatic" : smallCard ? "product" : "empty"

  async function pick(file: File | undefined) {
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
      onChange({ ...(tile ? {} : { target: { kind: "all" } as const }), ...current, imageId, focusX: 50, focusY: 50 })
    } catch (error) {
      toast.error(error instanceof Error && error.message === "NOT_AN_IMAGE" ? t("notAnImage") : t("uploadFailed"))
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ""
    }
  }

  /** A banner or small card is nothing without its photo; a tile keeps its title and link. */
  const removePhoto = () => {
    if (!tile) return onChange(undefined)
    const rest = { ...current }
    delete rest.imageId
    onChange({ ...rest, focusX: 50, focusY: 50 })
  }

  return (
    <details className="group rounded-xl border">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-xl px-3 focus-ring [&::-webkit-details-marker]:hidden">
        <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-muted">
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element -- Convex storage / blob URL
            <img src={url} alt="" className="size-full object-cover" />
          ) : null}
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{t(`slots.${slot}`)}</span>
        <span className="shrink-0 text-xs text-muted-foreground">{t(`status.${status}`)}</span>
        <ChevronDownIcon className="size-4 shrink-0 group-open:rotate-180" aria-hidden />
      </summary>

      <div className="flex flex-col gap-4 border-t p-3">
        {url ? (
          <div className={cn("relative overflow-hidden rounded-lg bg-muted", slot === "wide" ? "aspect-[1048/334]" : (PROMO_PAIR_SLOTS as readonly PromoBannerSlot[]).includes(slot) ? "aspect-[3/2] max-w-72" : "aspect-square max-w-56")}>
            {/* eslint-disable-next-line @next/next/no-img-element -- Convex storage / blob URL */}
            <img src={url} alt="" className="size-full object-cover" style={{ objectPosition: `${current.focusX}% ${current.focusY}%` }} />
          </div>
        ) : null}
        <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => void pick(e.target.files?.[0])} />
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={disabled || busy} onClick={() => input.current?.click()}>
            {busy ? <Loader2Icon className="animate-spin" /> : <ImagePlusIcon />}
            {busy ? t("uploading") : banner?.imageId ? t("replace") : t("add")}
          </Button>
          {banner?.imageId ? (
            <Button type="button" variant="ghost" disabled={disabled} onClick={removePhoto}>
              <Trash2Icon />
              {t(tile ? "removePhoto" : "remove")}
            </Button>
          ) : null}
          {banner && (tile || smallCard) ? (
            <Button type="button" variant="ghost" disabled={disabled} onClick={() => onChange(undefined)}>
              <RotateCcwIcon />
              {t("reset")}
            </Button>
          ) : null}
        </div>

        {banner?.imageId ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {(["focusX", "focusY"] as const).map((axis) => (
              <div key={axis} className="flex flex-col gap-1.5">
                <Label htmlFor={`${id}-${axis}`}>{t(axis)}</Label>
                <input
                  id={`${id}-${axis}`}
                  type="range"
                  min={0}
                  max={100}
                  value={current[axis]}
                  disabled={disabled}
                  onChange={(e) => onChange({ ...current, [axis]: Number(e.target.value) })}
                  className="min-h-11 accent-[var(--primary)]"
                />
              </div>
            ))}
          </div>
        ) : null}

        {tile || banner ? (
          <>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-title`}>{t("title")}</Label>
              <Input
                id={`${id}-title`}
                value={current.title ?? ""}
                maxLength={PROMO_BANNER_TITLE_MAX}
                disabled={disabled}
                onChange={(e) => onChange({ ...current, title: e.target.value === "" ? undefined : e.target.value })}
              />
              <p className="text-xs text-muted-foreground">{t("titleHint", { count: (current.title ?? "").length, max: PROMO_BANNER_TITLE_MAX })}</p>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-target`}>{t("opens")}</Label>
              <NativeSelect
                id={`${id}-target`}
                value={targetValue(current.target)}
                disabled={disabled}
                onChange={(e) => onChange({ ...current, target: targetOf(e.target.value as TargetValue) })}
              >
                {options.map((value) => (
                  <option key={value} value={value}>
                    {value.startsWith("category:") ? tc(value.slice("category:".length) as Category) : t(`targets.${value as "auto" | "all" | "sale"}`)}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </>
        ) : null}
      </div>
    </details>
  )
}
