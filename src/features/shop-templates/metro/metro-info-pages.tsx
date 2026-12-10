"use client"

import { ChevronRightIcon, ClockIcon, TruckIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import Image, { type StaticImageData } from "next/image"
import Link from "next/link"
import type { ReactNode } from "react"
import { cn } from "cn"
import { SOCIAL_NETWORKS, socialUrl, type SocialNetwork } from "../../../../convex/lib/shopInfo"
import facebookIcon from "@/assets/images/icons/facebook.png"
import instagramIcon from "@/assets/images/icons/instagram.png"
import locationIcon from "@/assets/images/icons/location.png"
import tiktokIcon from "@/assets/images/icons/tiktok.png"
import { WhatsAppIcon } from "@/features/public/whatsapp-icon"
import { countryName } from "@/features/shop/countries"
import { waChatLink } from "@/lib/whatsapp"
import type { TemplateInfoProps } from "../types"
import { METRO_TITLE } from "./fonts"
import { MetroPageFrame } from "./metro-page"
import { mapLink } from "./metro-rules"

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

/** The social platforms' icons (assets README, "Licensing"). */
const SOCIAL_IMAGE: Record<SocialNetwork, StaticImageData> = { instagram: instagramIcon, tiktok: tiktokIcon, facebook: facebookIcon }

/** A colour icon in a row's square; decorative, the row's label names it. */
function RowImage({ src }: { src: StaticImageData }) {
  return <Image src={src} alt="" width={28} height={28} className="size-7 object-contain" />
}

/** One contact row's layout: icon, label and value, then an arrow when it opens something. */
const ROW = "flex min-h-16 w-full items-center gap-4 p-4"

/**
 * One row of the contact list: the icon in a small tinted square, the label
 * and its value. With `href` the whole row is a link (a new tab) with an
 * arrow; without, it is plain information.
 */
function ContactRow({ icon, label, href, children }: { icon: ReactNode; label: string; href?: string; children: ReactNode }) {
  const ta = useTranslations("Public.about")
  const body = (
    <>
      <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-metro-soft text-primary [&_svg]:size-5">
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm text-metro-light">{label}</span>
        <span className="text-base font-medium break-words whitespace-pre-line text-primary">{children}</span>
      </span>
    </>
  )
  if (!href) return <li className={ROW}>{body}</li>
  return (
    <li>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer nofollow"
        className={cn(ROW, "group duration-300 hover:bg-metro-soft/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring")}
      >
        {body}
        <ChevronRightIcon className="size-5 shrink-0 text-metro-grey motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" aria-hidden />
        <span className="sr-only"> {ta("opensNewTab")}</span>
      </a>
    </li>
  )
}

/**
 * Metro's Contact page: one simple column. The title, a short paragraph
 * (the shop's description), then the contact details as rows: opening
 * hours first, then WhatsApp, the place on Google Maps, delivery areas and
 * social media, only what is filled. No form, no picture. Social links, hours and
 * delivery follow the About switch.
 */
export function MetroContact({ shop, look, currency, products }: TemplateInfoProps) {
  const t = useTranslations("TemplateShop.metro")
  const ta = useTranslations("Public.about")
  const about = look.sections.about
  const country = shop.country ? countryName(shop.country, shop.language) : null
  const socials = about ? SOCIAL_NETWORKS.flatMap((network) => (shop.socials?.[network] ? [{ network, handle: shop.socials[network] as string }] : [])) : []

  return (
    <MetroPageFrame
      shop={shop}
      look={look}
      currency={currency}
      products={products}
      mode="live"
      current="contact"
      title={t("nav.contact")}
      crumb={t("nav.contact")}
      subtitle={shop.description || t("contactLine", { shop: shop.name })}
    >
      <ul className="mb-20 w-full max-w-[640px] divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200">
        {/* Opening hours always come first when the shop has them. */}
        {about && shop.openingHours ? (
          <ContactRow icon={<ClockIcon />} label={ta("hours")}>
            {shop.openingHours}
          </ContactRow>
        ) : null}
        {shop.whatsappNumber ? (
          <ContactRow icon={<WhatsAppIcon className="size-7" />} label="WhatsApp" href={waChatLink(shop.whatsappNumber, "")}>
            {t("chat")}
          </ContactRow>
        ) : null}
        {shop.city && country ? (
          <ContactRow icon={<RowImage src={locationIcon} />} label={ta("location")} href={mapLink(shop.city, country)}>
            {shop.city}, {country}
          </ContactRow>
        ) : null}
        {about && shop.deliveryAreas ? (
          <ContactRow icon={<TruckIcon />} label={ta("delivery")}>
            {shop.deliveryAreas}
          </ContactRow>
        ) : null}
        {socials.map(({ network, handle }) => (
          <ContactRow key={network} icon={<RowImage src={SOCIAL_IMAGE[network]} />} label={ta(`networks.${network}`)} href={socialUrl(network, handle)}>
            @{handle}
          </ContactRow>
        ))}
      </ul>
    </MetroPageFrame>
  )
}
