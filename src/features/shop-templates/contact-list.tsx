"use client"

import { ChevronRightIcon, ClockIcon, TruckIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import Image, { type StaticImageData } from "next/image"
import type { ReactNode } from "react"
import { cn } from "cn"
import { SOCIAL_NETWORKS, socialUrl, type SocialNetwork } from "../../../convex/lib/shopInfo"
import facebookIcon from "@/assets/images/icons/facebook.png"
import instagramIcon from "@/assets/images/icons/instagram.png"
import locationIcon from "@/assets/images/icons/location.png"
import tiktokIcon from "@/assets/images/icons/tiktok.png"
import { WhatsAppIcon } from "@/features/public/whatsapp-icon"
import { countryName } from "@/features/shop/countries"
import { shopChatLink } from "./chat-link"
import { mapLink } from "./page-rules"
import type { TemplateMode, TemplateShop } from "./types"

/** The social platforms' icons (assets README, "Licensing"). */
const SOCIAL_IMAGE: Record<SocialNetwork, StaticImageData> = { instagram: instagramIcon, tiktok: tiktokIcon, facebook: facebookIcon }

/** A colour icon in a row's square; decorative, the row's label names it. */
function RowImage({ src }: { src: StaticImageData }) {
  return <Image src={src} alt="" width={28} height={28} className="size-7 object-contain" />
}

/** How a template draws the list. */
export type ContactListStyle = {
  list: string
  square: string
  label: string
  value: string
  link: string
  arrow: string
}

/** One contact row's layout: icon, label and value, then an arrow when it opens something. */
const ROW = "flex min-h-16 w-full items-center gap-4 p-4"

/**
 * One row of the contact list: the icon in a small tinted square, the label
 * and its value. With `href` the whole row is a link (a new tab) with an
 * arrow; without, it is plain information.
 */
function ContactRow({ icon, label, href, style, children }: { icon: ReactNode; label: string; href?: string; style: ContactListStyle; children: ReactNode }) {
  const ta = useTranslations("Public.about")
  const body = (
    <>
      <span aria-hidden className={cn("flex size-11 shrink-0 items-center justify-center [&_svg]:size-5", style.square)}>
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={cn("text-sm", style.label)}>{label}</span>
        <span className={cn("text-base font-medium break-words whitespace-pre-line", style.value)}>{children}</span>
      </span>
    </>
  )
  if (!href) return <li className={ROW}>{body}</li>
  return (
    <li>
      <a href={href} target="_blank" rel="noopener noreferrer nofollow" className={cn(ROW, "group focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring", style.link)}>
        {body}
        <ChevronRightIcon className={cn("size-5 shrink-0 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5", style.arrow)} aria-hidden />
        <span className="sr-only"> {ta("opensNewTab")}</span>
      </a>
    </li>
  )
}

/**
 * A template's contact details as rows (CLAUDE.md "Shop templates"):
 * opening hours first, then WhatsApp, the place on Google Maps, delivery
 * areas and social media, only what is filled. No form. Social links, hours
 * and delivery follow the About switch.
 */
export function ContactList({ shop, about, chatLabel, style, mode }: { shop: TemplateShop; about: boolean; chatLabel: string; style: ContactListStyle; mode: TemplateMode }) {
  const chat = shopChatLink(shop.whatsappNumber, mode)
  const ta = useTranslations("Public.about")
  const country = shop.country ? countryName(shop.country, shop.language) : null
  const socials = about ? SOCIAL_NETWORKS.flatMap((network) => (shop.socials?.[network] ? [{ network, handle: shop.socials[network] as string }] : [])) : []

  return (
    <ul className={cn("w-full max-w-[640px] overflow-hidden border", style.list)}>
      {/* Opening hours always come first when the shop has them. */}
      {about && shop.openingHours ? (
        <ContactRow style={style} icon={<ClockIcon />} label={ta("hours")}>
          {shop.openingHours}
        </ContactRow>
      ) : null}
      {chat ? (
        <ContactRow style={style} icon={<WhatsAppIcon className="size-7" />} label="WhatsApp" href={chat}>
          {chatLabel}
        </ContactRow>
      ) : null}
      {shop.city && country ? (
        <ContactRow style={style} icon={<RowImage src={locationIcon} />} label={ta("location")} href={mapLink(shop.city, country)}>
          {shop.city}, {country}
        </ContactRow>
      ) : null}
      {about && shop.deliveryAreas ? (
        <ContactRow style={style} icon={<TruckIcon />} label={ta("delivery")}>
          {shop.deliveryAreas}
        </ContactRow>
      ) : null}
      {socials.map(({ network, handle }) => (
        <ContactRow style={style} key={network} icon={<RowImage src={SOCIAL_IMAGE[network]} />} label={ta(`networks.${network}`)} href={socialUrl(network, handle)}>
          @{handle}
        </ContactRow>
      ))}
    </ul>
  )
}
