"use client"

import { useMutation, useQuery } from "convex/react"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"
import { api } from "../../../../convex/_generated/api"
import type { FilterAccess } from "../../../../convex/lib/looks/filters"
import type { Currency } from "../../../../convex/lib/money"
import { canUseTemplate, templateOf, withTemplate, type TemplateId } from "../../../../convex/lib/templates/registry"
import { needsTemplateReview } from "../../../../convex/lib/templates/requests"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog"
import { LookPreview, type PreviewProduct } from "@/features/shop-looks/editor/look-preview"
import { ProNote } from "@/features/shop-looks/editor/pro-note"
import type { LookEditorState, MineLook } from "@/features/shop-looks/editor/use-look-editor"
import { withExampleHero } from "../example-hero"
import { TemplatePicker } from "../picker/template-picker"
import type { TemplateShop } from "../types"
import { useErrorMessage } from "@/lib/use-error-message"
import { useHeroExamples } from "../use-hero-examples"
import { FullPreviewLink } from "./full-preview-link"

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
 * template, with examples in the hero places not filled yet. A switch that
 * needs no review changes the draft (publish as usual); one that does is
 * submitted to Shopvano from the same preview, and the shop stays as it is.
 * Every saved setting is kept either way.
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
  const live = mine.templateSwitch.live
  const needsPlan = !canUseTemplate(mine.templatesEntitled, live, current)
  const tr = useTranslations("TemplateRequests")
  const errorMessage = useErrorMessage()
  const viewer = useQuery(api.users.viewer, {})
  const submit = useMutation(api.templateRequests.submit)
  const [busy, setBusy] = useState(false)
  const { templateSwitch } = mine
  const reviewed = (id: TemplateId) => needsTemplateReview(templateSwitch, templateSwitch.live, id)
  const canRequest = viewer?.permissions.includes("ownShop.manage") === true
  const review = pending !== null && reviewed(pending)
  // A reviewed switch needs the owner or a Manager, a free slot and the template in the plan.
  const blocked = review
    ? !canRequest
      ? tr("notAllowed")
      : templateSwitch.pending
        ? tr("onePending")
        : !canUseTemplate(mine.templatesEntitled, live, pending)
          ? tr("needsPlan")
          : null
    : null

  async function onConfirm() {
    if (!pending) return
    if (!review) {
      editor.switchTemplate(pending)
      setPending(null)
      return
    }
    setBusy(true)
    try {
      await submit({ template: pending })
      toast.success(tr("submitted"))
      setPending(null)
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }
  const examples = useHeroExamples()
  const next = pending
    ? withExampleHero(
        editor.previewOf(withTemplate(editor.draft, pending), { event: preview.banner === "event" }),
        editor.draft.overrides.heroCards,
        editor.photoUrl,
        examples,
      )
    : null

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{t("intro")}</p>
      <TemplatePicker value={current} entitled={mine.templatesEntitled} live={live} disabled={disabled} available={mine.availableTemplates} onSelect={(id) => (id === current ? undefined : setPending(id))} />
      <p className="text-xs text-muted-foreground">{t("keepsSettings")}</p>
      {needsPlan ? <ProNote feature="allTemplates" /> : null}

      <Dialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
        {/* The title and buttons stay in view; only the preview scrolls. */}
        <DialogContent className="flex max-h-[92dvh] flex-col sm:max-w-md">
          <DialogTitle>{pending ? t("switchTitle", { name: t(`names.${pending}`) }) : null}</DialogTitle>
          <DialogDescription>{review ? tr("switchBody") : t("switchBody")}</DialogDescription>
          {blocked ? <p className="text-sm text-muted-foreground">{blocked}</p> : null}
          {pending && next ? (
            <div className="flex min-h-0 flex-1 flex-col items-center gap-3 overflow-y-auto">
              {next.example ? <p className="text-center text-xs text-muted-foreground">{t(`examples.${next.example}Note`)}</p> : null}
              <FullPreviewLink template={pending} />
              {!canUseTemplate(mine.templatesEntitled, live, pending) ? <ProNote feature="allTemplates" /> : null}
              <LookPreview
                look={next.look}
                shop={preview.shop}
                currency={preview.currency}
                products={preview.products}
                filters={preview.filters}
                label={t("previewLabel", { name: t(`names.${pending}`) })}
                className="shrink-0"
              />
            </div>
          ) : null}
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>{t("cancel")}</DialogClose>
            <Button disabled={busy || blocked !== null} onClick={() => void onConfirm()}>
              {review ? tr("submit") : pending ? t("switchConfirm", { name: t(`names.${pending}`) }) : null}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
