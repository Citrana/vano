"use client"

import { useTranslations } from "next-intl"
import { useState } from "react"
import type { FilterAccess } from "../../../../convex/lib/looks/filters"
import type { Currency } from "../../../../convex/lib/money"
import { FREE_TEMPLATE, templateOf, withTemplate, type TemplateId } from "../../../../convex/lib/templates/registry"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog"
import { LookPreview, type PreviewProduct } from "@/features/shop-looks/editor/look-preview"
import { ProNote } from "@/features/shop-looks/editor/pro-note"
import type { LookEditorState, MineLook } from "@/features/shop-looks/editor/use-look-editor"
import { TemplatePicker } from "../picker/template-picker"
import type { TemplateShop } from "../types"

/** What the previews draw (the editor's preview data). */
export type TemplatePreviewData = {
  shop: TemplateShop
  currency: Currency
  products: PreviewProduct[]
  filters?: FilterAccess
  /** Which banner the editor's preview shows (the switch preview shows the same). */
  banner: "event" | "normal"
}

/**
 * The look editor's "Template" panel (CLAUDE.md "Shop templates"): the
 * tiles, and before switching a short preview of the shop in the new
 * template. Switching changes the draft only (publish as usual) and keeps
 * every saved setting; the editor then shows the new template's options.
 */
export function TemplatesSection({
  editor,
  mine,
  disabled,
  preview,
}: {
  editor: LookEditorState
  mine: MineLook
  disabled: boolean
  preview: TemplatePreviewData
}) {
  const t = useTranslations("ShopTemplates")
  const current = templateOf(editor.draft)
  const [pending, setPending] = useState<TemplateId | null>(null)
  const needsPlan = !mine.templatesEntitled && current !== FREE_TEMPLATE

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{t("intro")}</p>
      <TemplatePicker value={current} entitled={mine.templatesEntitled} disabled={disabled} onSelect={(id) => (id === current ? undefined : setPending(id))} />
      <p className="text-xs text-muted-foreground">{t("keepsSettings")}</p>
      {needsPlan ? <ProNote feature="allTemplates" /> : null}

      <Dialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
          <DialogTitle>{pending ? t("switchTitle", { name: t(`names.${pending}`) }) : null}</DialogTitle>
          <DialogDescription>{t("switchBody")}</DialogDescription>
          {pending ? (
            <div className="flex justify-center">
              <LookPreview
                look={editor.previewOf(withTemplate(editor.draft, pending), { event: preview.banner === "event" })}
                shop={preview.shop}
                currency={preview.currency}
                products={preview.products}
                filters={preview.filters}
                label={t("previewLabel", { name: t(`names.${pending}`) })}
              />
            </div>
          ) : null}
          {pending && !mine.templatesEntitled && pending !== FREE_TEMPLATE ? <ProNote feature="allTemplates" /> : null}
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>{t("cancel")}</DialogClose>
            <Button
              onClick={() => {
                if (pending) editor.switchTemplate(pending)
                setPending(null)
              }}
            >
              {pending ? t("switchConfirm", { name: t(`names.${pending}`) }) : null}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
