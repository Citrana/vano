"use client"

import { useTranslations } from "next-intl"
import Link from "next/link"
import { cn } from "cn"
import { ContactList, type ContactListStyle } from "../contact-list"
import type { TemplateBundlesProps, TemplateInfoProps } from "../types"
import { BundlesView } from "@/features/public/bundle/bundles-view"
import { METRO_TITLE } from "./fonts"
import { MetroPageFrame } from "./metro-page"

/**
 * Metro's About page (the original template's): the shop's name and
 * description as its one paragraph, then opening hours and delivery areas
 * (when filled and the About switch is on), and "Continue Shopping" to the
 * Shop page. Only the shop's own data (CLAUDE.md "Shop templates").
 */
export function MetroAbout({ shop, look, currency, products, mode = "live" }: TemplateInfoProps) {
  const t = useTranslations("TemplateShop.metro")
  const ta = useTranslations("Public.about")
  const details = look.sections.about
    ? [
        { label: ta("hours"), value: shop.openingHours },
        { label: ta("delivery"), value: shop.deliveryAreas },
      ].filter((d) => d.value)
    : []

  return (
    <MetroPageFrame shop={shop} look={look} currency={currency} products={products} mode={mode} current="about" title={t("nav.about")} crumb={t("nav.about")}>
      <div className="flex flex-col items-start gap-6 pb-10">
        <p className="max-w-[600px] text-base text-metro-light">
          <span className="text-lg font-semibold text-primary">{shop.name}</span>
          {shop.description ? ` ${shop.description}` : null}
        </p>
        {details.length > 0 ? (
          <dl className="flex max-w-[600px] flex-col gap-3">
            {details.map((d) => (
              <div key={d.label}>
                <dt className={cn(METRO_TITLE, "text-base font-semibold")}>{d.label}</dt>
                <dd className="text-base whitespace-pre-line text-metro-light">{d.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        <Link
          href={`/${shop.slug}/shop`}
          className="flex h-11 w-52 items-center justify-center bg-primary text-primary-foreground duration-300 hover:bg-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {t("continueShopping")}
        </Link>
      </div>
    </MetroPageFrame>
  )
}

const CONTACT_STYLE: ContactListStyle = {
  list: "mb-20 divide-y divide-gray-100 rounded-xl border-gray-200",
  square: "rounded-lg bg-metro-soft text-primary",
  label: "text-metro-light",
  value: "text-primary",
  link: "duration-300 hover:bg-metro-soft/60",
  arrow: "text-metro-grey",
}

/**
 * Metro's Contact page: one simple column. The title, a short paragraph
 * (the shop's description), then the contact details as rows (`ContactList`).
 * No form, no picture.
 */
export function MetroContact({ shop, look, currency, products, mode = "live" }: TemplateInfoProps) {
  const t = useTranslations("TemplateShop.metro")

  return (
    <MetroPageFrame
      shop={shop}
      look={look}
      currency={currency}
      products={products}
      mode={mode}
      current="contact"
      title={t("nav.contact")}
      crumb={t("nav.contact")}
      subtitle={shop.description || t("contactLine", { shop: shop.name })}
    >
      <ContactList shop={shop} about={look.sections.about} chatLabel={t("chat")} style={CONTACT_STYLE} mode={mode} />
    </MetroPageFrame>
  )
}

/** The Bundles page inside Metro's page frame (CLAUDE.md "Bundles"). */
export function MetroBundles({ shop, look, currency, products, deals, mode = "live" }: TemplateBundlesProps) {
  const t = useTranslations("TemplateShop.metro")
  return (
    <MetroPageFrame shop={shop} look={look} currency={currency} products={products} mode={mode} current="bundles" title={t("nav.bundles")} crumb={t("nav.bundles")}>
      <div className="pb-16">
        <BundlesView slug={shop.slug} currency={currency} deals={deals} whatsappNumber={shop.whatsappNumber} />
      </div>
    </MetroPageFrame>
  )
}
