"use client"

import { useMutation, useQuery } from "convex/react"
import { Loader2Icon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useRouter } from "next/navigation"
import { useMemo, useState } from "react"
import { toast } from "sonner"
import { api } from "../../../../convex/_generated/api"
import { mapBannerImage, resolveLook } from "../../../../convex/lib/looks/resolve"
import { needsTemplateReview } from "../../../../convex/lib/templates/requests"
import { heroCardsComplete } from "../../../../convex/lib/looks/heroCards"
import { FREE_TEMPLATE, templateDeclaration, templateOf, withTemplate, type TemplateId } from "../../../../convex/lib/templates/registry"
import { LoadingState } from "@/components/states/states"
import { Button } from "@/components/ui/button"
import { DEMO_CURRENCY } from "@/features/marketing/demo/demo-shop"
import { LookPreview } from "@/features/shop-looks/editor/look-preview"
import { PREVIEW_SECTIONS_MAX, previewProducts } from "@/features/shop-looks/editor/section-state"
import { useSampleProducts } from "@/features/shop-looks/editor/use-sample-products"
import { useErrorMessage } from "@/lib/use-error-message"
import { FullPreviewLink } from "../editor/full-preview-link"
import { withExampleHero } from "../example-hero"
import { TemplatePicker } from "../picker/template-picker"
import { useHeroExamples } from "../use-hero-examples"

/**
 * Onboarding's "Choose a template" step (CLAUDE.md "Shop templates"),
 * right after the shop is created: the tiles and a live preview of the
 * shop in the picked template. Continue saves and publishes it (a template
 * the plan doesn't include is kept as a draft, published after an
 * upgrade); Skip keeps Classic. Everything can be changed later in Shop look.
 */
export function TemplateStep({ next }: { next: string }) {
  const t = useTranslations("ShopTemplates.onboarding")
  const tt = useTranslations("ShopTemplates")
  const errorMessage = useErrorMessage()
  const router = useRouter()
  const mine = useQuery(api.shopLooks.mine, {})
  const shop = useQuery(api.shops.myShop, {})
  const products = useQuery(api.products.listMine, {})
  const saveDraft = useMutation(api.shopLooks.saveDraft)
  const publish = useMutation(api.shopLooks.publish)
  const samples = useSampleProducts()
  const examples = useHeroExamples()
  const [picked, setPicked] = useState<TemplateId | null>(null)
  const [busy, setBusy] = useState(false)

  const base = mine?.editing
  const choice = picked ?? (base ? templateOf(base) : FREE_TEMPLATE)
  // The shop in the picked template, with examples in the hero places not filled yet.
  const shown = useMemo(() => {
    if (!base || !mine) return null
    const urlOf = (id: string) => mine.bannerUrls[id] ?? null
    const look = mapBannerImage(resolveLook(withTemplate(base, choice)), urlOf)
    return withExampleHero(look, base.overrides.heroCards, urlOf, examples)
  }, [base, mine, choice, examples])

  if (!mine || !shop || !products || !shown || !base) return <LoadingState className="min-h-[60vh]" />
  const { look, example } = shown

  const own = products.filter((p) => !p.hidden && !p.overLimit)
  const preview = previewProducts(own, samples, PREVIEW_SECTIONS_MAX)
  const entitled = mine.templatesEntitled || choice === FREE_TEMPLATE

  // A card hero can't go live before its three cards are filled (in Shop look).
  const needsCards = look.template !== "classic" && templateDeclaration({ template: choice }).hero === "cards" && !heroCardsComplete(base.overrides.heroCards)

  async function onContinue() {
    if (!base) return
    setBusy(true)
    try {
      // A shop that already published: switching is a request, made in Shop look.
      if (choice !== templateOf(base) && needsTemplateReview(mine!.templateSwitch, mine!.templateSwitch.live, choice)) {
        router.replace("/dashboard/look?section=templates")
        return
      }
      if (choice !== templateOf(base)) {
        await saveDraft({ look: withTemplate(base, choice) })
        // Not in the plan: kept as a draft, published from Shop look after an upgrade.
        if (entitled && !needsCards) await publish({})
      }
      router.replace(next)
    } catch (error) {
      toast.error(errorMessage(error))
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="font-heading text-3xl font-bold tracking-tight">{t("title")}</h1>
        <p className="text-muted-foreground">{t("subtitle")}</p>
      </div>
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_300px] md:items-start">
        <div className="flex flex-col gap-4">
          <TemplatePicker value={choice} entitled={mine.templatesEntitled} live={mine.templateSwitch.live} available={mine.availableTemplates} disabled={busy} onSelect={setPicked} />
          {!entitled ? <p className="text-sm text-muted-foreground">{t("lockedNote")}</p> : null}
          {needsCards ? <p className="text-sm text-muted-foreground">{t("cardsNote")}</p> : null}
          <p className="text-xs text-muted-foreground">{t("later")}</p>
        </div>
        <div className="flex flex-col items-center gap-2 md:sticky md:top-6">
          <LookPreview
            look={look}
            shop={{
              name: shop.name,
              slug: shop.slug,
              language: shop.language,
              logoUrl: shop.logoUrl,
              description: shop.description ?? null,
              city: shop.city,
              country: shop.country,
              openingHours: shop.openingHours ?? null,
              deliveryAreas: shop.deliveryAreas ?? null,
              socials: shop.socials ?? {},
              whatsappNumber: shop.whatsappNumber,
              categories: shop.categories,
            }}
            currency={own.length === 0 ? DEMO_CURRENCY : shop.currency}
            products={preview.products}
            label={t("previewLabel")}
          />
          {preview.sample ? <p className="text-center text-xs text-muted-foreground">{t("sampleNote")}</p> : null}
          {example ? <p className="max-w-[300px] text-center text-xs text-muted-foreground">{tt(`examples.${example}Note`)}</p> : null}
          <FullPreviewLink template={choice} />
        </div>
      </div>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="ghost" disabled={busy} onClick={() => router.replace(next)}>
          {t("skip")}
        </Button>
        <Button type="button" disabled={busy} onClick={() => void onContinue()}>
          {busy ? <Loader2Icon className="animate-spin" /> : null}
          {busy ? t("saving") : t("continue")}
        </Button>
      </div>
    </div>
  )
}
