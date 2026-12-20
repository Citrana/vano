"use client"

import { useTranslations } from "next-intl"
import { useId } from "react"
import type { Id } from "../../../../convex/_generated/dataModel"
import { SPOTLIGHT_TITLE_MAX } from "../../../../convex/lib/looks/spotlight"
import { templateDeclaration } from "../../../../convex/lib/templates/registry"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import type { LookEditorState } from "@/features/shop-looks/editor/use-look-editor"

/** A product the seller can put in the spotlight (visible in the shop). */
export type SpotlightChoice = { _id: string; name: string; coverUrl: string | null }

/**
 * The "Spotlight" panel (CLAUDE.md "Shop templates"), for templates with
 * a spotlight band: pick one of the shop's visible products and,
 * optionally, the band's title. The text is the product's own description.
 * Its place on the page is set in Sections.
 */
export function SpotlightSection({ editor, products, disabled }: { editor: LookEditorState; products: readonly SpotlightChoice[]; disabled: boolean }) {
  const t = useTranslations("ShopTemplates.spotlight")
  const id = useId()
  const spotlight = editor.draft.overrides.spotlight
  // A band is its own section; otherwise the product is the card beside the slider.
  const band = templateDeclaration(editor.draft).sectionIds.includes("spotlight")
  const picked = spotlight ? products.find((p) => p._id === spotlight.productId) : undefined

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-muted-foreground">{t(band ? "intro" : "introCard")}</p>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-product`}>{t("product")}</Label>
        <NativeSelect
          id={`${id}-product`}
          value={spotlight?.productId ?? ""}
          disabled={disabled || products.length === 0}
          onChange={(e) =>
            editor.setOverride(
              "spotlight",
              e.target.value ? { productId: e.target.value as Id<"products">, title: spotlight?.title } : undefined,
            )
          }
        >
          <option value="">{t("none")}</option>
          {products.map((p) => (
            <option key={p._id} value={p._id}>
              {p.name}
            </option>
          ))}
        </NativeSelect>
        {products.length === 0 ? <p className="text-xs text-muted-foreground">{t("noProducts")}</p> : null}
        {spotlight && !picked ? <p className="text-xs text-muted-foreground">{t("notVisible")}</p> : null}
      </div>
      {picked?.coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- Convex storage URL
        <img src={picked.coverUrl} alt="" className="aspect-square w-32 rounded-lg border object-cover" />
      ) : null}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-title`}>{t("title")}</Label>
        <Input
          id={`${id}-title`}
          value={spotlight?.title ?? ""}
          maxLength={SPOTLIGHT_TITLE_MAX}
          placeholder={t("titlePlaceholder")}
          disabled={disabled || !spotlight}
          onChange={(e) => spotlight && editor.setOverride("spotlight", { productId: spotlight.productId, title: e.target.value || undefined })}
        />
        <p className="text-xs text-muted-foreground">{t("titleHint", { max: SPOTLIGHT_TITLE_MAX })}</p>
      </div>
      {band ? <p className="text-xs text-muted-foreground">{t("textHint")}</p> : null}
    </div>
  )
}
