"use client"

import { useTranslations } from "next-intl"
import Link from "next/link"
import type { ReactNode } from "react"
import { cn } from "cn"
import { SOCIAL_NETWORKS, socialUrl } from "../../../../convex/lib/shopInfo"
import { countryName } from "@/features/shop/countries"
import { waChatLink } from "@/lib/whatsapp"
import type { TemplateInfoProps } from "../types"
import { METRO_TITLE } from "./fonts"
import { MetroPageFrame } from "./metro-page"

/**
 * Metro's About page (the original template's): the shop's name and
 * description as its one paragraph, then opening hours and delivery areas
 * (when filled and the About switch is on), and "Continue Shopping" to the
 * Shop page. Only the shop's own data (CLAUDE.md "Shop templates").
 */
export function MetroAbout({ shop, look, currency, products }: TemplateInfoProps) {
  const t = useTranslations("TemplateShop.metro")
  const ta = useTranslations("Public.about")
  const details = look.sections.about
    ? [
        { label: ta("hours"), value: shop.openingHours },
        { label: ta("delivery"), value: shop.deliveryAreas },
      ].filter((d) => d.value)
    : []

  return (
    <MetroPageFrame shop={shop} look={look} currency={currency} products={products} mode="live" current="about" title={t("nav.about")} crumb={t("nav.about")}>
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

/** One row, in the original contact form's style: a bold label over a line with a bottom border. */
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className={cn(METRO_TITLE, "px-2 text-base font-semibold")}>{label}</dt>
      <dd className="w-full border-b-2 px-2 py-1 text-base font-medium break-words">{children}</dd>
    </div>
  )
}

const LINK = "inline-flex min-h-11 items-center underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"

/**
 * Metro's Contact page (the original template's, with the shop's social
 * media and contact details where its form was): WhatsApp, Instagram,
 * TikTok, Facebook, the city, opening hours and delivery areas, only what
 * is filled. Social links, hours and delivery follow the About switch.
 */
export function MetroContact({ shop, look, currency, products }: TemplateInfoProps) {
  const t = useTranslations("TemplateShop.metro")
  const ta = useTranslations("Public.about")
  const about = look.sections.about
  const place = shop.city && shop.country ? `${shop.city}, ${countryName(shop.country, shop.language)}` : null

  return (
    <MetroPageFrame shop={shop} look={look} currency={currency} products={products} mode="live" current="contact" title={t("nav.contact")} crumb={t("nav.contact")}>
      <div className="pb-20">
        <h2 className={cn(METRO_TITLE, "text-3xl font-semibold")}>{t("getInTouch")}</h2>
        <dl className="flex w-full max-w-[500px] flex-col gap-6 py-6">
          {shop.whatsappNumber ? (
            <Row label="WhatsApp">
              <a href={waChatLink(shop.whatsappNumber, "")} target="_blank" rel="noopener noreferrer" className={LINK}>
                {t("chat")}
              </a>
            </Row>
          ) : null}
          {about
            ? SOCIAL_NETWORKS.map((network) => {
                const handle = shop.socials?.[network]
                return handle ? (
                  <Row key={network} label={ta(`networks.${network}`)}>
                    <a href={socialUrl(network, handle)} target="_blank" rel="noopener noreferrer nofollow" className={LINK}>
                      @{handle}
                      <span className="sr-only"> {ta("opensNewTab")}</span>
                    </a>
                  </Row>
                ) : null
              })
            : null}
          {place ? <Row label={ta("location")}>{place}</Row> : null}
          {about && shop.openingHours ? <Row label={ta("hours")}>{shop.openingHours}</Row> : null}
          {about && shop.deliveryAreas ? <Row label={ta("delivery")}>{shop.deliveryAreas}</Row> : null}
        </dl>
      </div>
    </MetroPageFrame>
  )
}
