"use client"

import { ArrowRightIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import Link from "next/link"
import { ContactList, type ContactListStyle } from "../contact-list"
import type { TemplateBundlesProps, TemplateInfoProps } from "../types"
import { BundlesView } from "@/features/public/bundle/bundles-view"
import { AuraPageTitle } from "./aura-chrome"
import { AuraFrame } from "./aura-page"
import { AuraSpecs } from "./aura-specs"

const CONTACT_STYLE: ContactListStyle = {
  list: "divide-y divide-slate-100 rounded-3xl border-slate-200",
  square: "rounded-full bg-slate-100 text-slate-700",
  label: "text-slate-500",
  value: "text-slate-800",
  link: "transition hover:bg-slate-50",
  arrow: "text-slate-400",
}

/**
 * Aura's About page (the original had none; in its page-title style): the
 * shop's description, opening hours and delivery areas (with the About
 * switch on), a way to the Shop page and the highlights cards.
 */
export function AuraAbout({ shop, look, currency, products, filtersSearch = false, mode = "live" }: TemplateInfoProps) {
  const t = useTranslations("TemplateShop.aura")
  const ta = useTranslations("Public.about")
  const details = look.sections.about
    ? [
        { label: ta("hours"), value: shop.openingHours },
        { label: ta("delivery"), value: shop.deliveryAreas },
      ].filter((d) => d.value)
    : []

  return (
    <AuraFrame shop={shop} look={look} currency={currency} products={products} mode={mode} search={filtersSearch} current="about" className="pb-16">
      <AuraPageTitle heading={t("nav.about")} text={shop.name}>
        <Link href={`/${shop.slug}/shop`} className="flex min-h-11 items-center gap-1 text-sm text-green-700 hover:underline focus-ring">
          {t("aboutMore")}
          <ArrowRightIcon className="size-3.5" aria-hidden />
        </Link>
      </AuraPageTitle>
      {shop.description ? <p className="max-w-2xl whitespace-pre-line text-slate-600">{shop.description}</p> : null}
      {details.length > 0 ? (
        <dl className="mt-8 flex max-w-2xl flex-col gap-4">
          {details.map((d) => (
            <div key={d.label}>
              <dt className="font-medium text-slate-800">{d.label}</dt>
              <dd className="text-sm whitespace-pre-line text-slate-600">{d.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <AuraSpecs highlights={look.highlights} />
    </AuraFrame>
  )
}

/** Aura's Contact page: the title, a line, and the contact rows (`ContactList`). No form. */
export function AuraContact({ shop, look, currency, products, filtersSearch = false, mode = "live" }: TemplateInfoProps) {
  const t = useTranslations("TemplateShop.aura")

  return (
    <AuraFrame shop={shop} look={look} currency={currency} products={products} mode={mode} search={filtersSearch} current="contact" className="pb-20">
      <AuraPageTitle heading={t("nav.contact")} text={shop.description || t("contactLine", { shop: shop.name })} />
      <ContactList shop={shop} about={look.sections.about} chatLabel={t("chat")} style={CONTACT_STYLE} mode={mode} />
    </AuraFrame>
  )
}

/** The Bundles page inside Aura's frame (CLAUDE.md "Bundles"). */
export function AuraBundles({ shop, look, currency, products, deals, filtersSearch = false, mode = "live" }: TemplateBundlesProps) {
  const t = useTranslations("TemplateShop.aura")
  return (
    <AuraFrame shop={shop} look={look} currency={currency} products={products} mode={mode} search={filtersSearch} current="bundles" className="pb-16">
      <AuraPageTitle heading={t("nav.bundles")} text={shop.name} />
      <BundlesView slug={shop.slug} currency={currency} deals={deals} whatsappNumber={shop.whatsappNumber} />
    </AuraFrame>
  )
}
