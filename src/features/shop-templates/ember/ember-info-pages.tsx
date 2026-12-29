"use client"

import { ClockIcon, MapPinIcon, Share2Icon, TruckIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import type { ComponentType, ReactNode, SVGProps } from "react"
import { cn } from "cn"
import { SOCIAL_NETWORKS, socialUrl } from "../../../../convex/lib/shopInfo"
import { WhatsAppIcon } from "@/features/public/whatsapp-icon"
import { countryName } from "@/features/shop/countries"
import { shopChatLink } from "../chat-link"
import { mapLink } from "../page-rules"
import { SOCIAL_ICON } from "../social-icons"
import type { TemplateBundlesProps, TemplateInfoProps } from "../types"
import { BundlesView } from "@/features/public/bundle/bundles-view"
import { EmberLink } from "./ember-chrome"
import { EmberPageFrame } from "./ember-page"

const BOX = "border border-ember-line bg-white shadow-[0_0_14px_rgba(0,0,0,0.06)]"

/**
 * Ember's About page (the original template's): one centred card, "Welcome
 * to {shop}" with the shop's description between two short accent lines,
 * opening hours and delivery areas (when filled and the About switch is
 * on), and "Shop now". The original's team, testimonials and made-up
 * numbers are left out.
 */
export function EmberAbout({ shop, look, currency, products, mode = "live" }: TemplateInfoProps) {
  const t = useTranslations("TemplateShop.ember")
  const ta = useTranslations("Public.about")
  const details = look.sections.about
    ? [
        { label: ta("hours"), value: shop.openingHours },
        { label: ta("delivery"), value: shop.deliveryAreas },
      ].filter((d) => d.value)
    : []

  return (
    <EmberPageFrame shop={shop} look={look} currency={currency} products={products} mode={mode} current="about" crumb={t("nav.about")} title={t("nav.about")}>
      <div className={cn(BOX, "mt-[30px] flex flex-col items-center px-5 py-14 text-center @3xl/shop:px-[67px] @3xl/shop:py-[70px]")}>
        <h2 className="text-2xl font-semibold text-balance">{t("welcome", { shop: shop.name })}</h2>
        {shop.description ? (
          <div className="relative mt-5 w-full">
            <span aria-hidden className="absolute -top-2 -left-3 h-1 w-[70px] bg-primary" />
            <p className="py-2 text-sm leading-6 text-pretty whitespace-pre-line">{shop.description}</p>
            <span aria-hidden className="absolute -right-3 -bottom-2 h-1 w-[70px] bg-primary" />
          </div>
        ) : null}
        {details.length > 0 ? (
          <dl className="mt-8 flex flex-col gap-4">
            {details.map((d) => (
              <div key={d.label}>
                <dt className="text-sm font-bold">{d.label}</dt>
                <dd className="text-sm whitespace-pre-line text-ember-grey">{d.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        <EmberLink
          href={`/${shop.slug}/shop`}
          mode={mode}
          className="mt-8 flex h-11 w-36 items-center justify-center rounded-full bg-ember-ink text-xs font-semibold text-white duration-300 hover:bg-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {t("shopNow")}
        </EmberLink>
      </div>
    </EmberPageFrame>
  )
}

function Box({ icon: Icon, title, children }: { icon: ComponentType<SVGProps<SVGSVGElement>>; title: string; children: ReactNode }) {
  return (
    <li className={cn(BOX, "flex flex-col items-center gap-2 px-5 py-8 text-center")}>
      <Icon className="size-12 text-primary" aria-hidden />
      <h2 className="mt-2 text-[17px] font-semibold uppercase">{title}</h2>
      <div className="max-w-full text-xs leading-5 break-words whitespace-pre-line text-ember-grey">{children}</div>
    </li>
  )
}

const BOX_LINK = "inline-flex min-h-11 items-center hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"

/**
 * Ember's Contact page: the original's three boxes (WhatsApp, the shop's
 * city on Google Maps, opening hours), then delivery areas and social
 * links. A box without data isn't shown. No map frame and no form.
 */
export function EmberContact({ shop, look, currency, products, mode = "live" }: TemplateInfoProps) {
  const t = useTranslations("TemplateShop.ember")
  const ta = useTranslations("Public.about")
  const about = look.sections.about
  const inert = mode === "preview"
  const chat = shopChatLink(shop.whatsappNumber, mode)
  const country = shop.country ? countryName(shop.country, shop.language) : null
  const socials = about ? SOCIAL_NETWORKS.flatMap((n) => (shop.socials?.[n] ? [{ network: n, handle: shop.socials[n] as string }] : [])) : []
  const external = { target: "_blank", rel: "noopener noreferrer nofollow", tabIndex: inert ? -1 : undefined }

  return (
    <EmberPageFrame shop={shop} look={look} currency={currency} products={products} mode={mode} current="contact" crumb={t("nav.contact")} title={t("nav.contact")}>
      <ul className="mt-[30px] grid gap-[30px] @3xl/shop:grid-cols-3">
        {chat ? (
          <Box icon={WhatsAppIcon} title={t("contactBoxes.chat")}>
            <a href={inert ? undefined : chat} {...external} className={BOX_LINK}>
              {t("chat")}
            </a>
          </Box>
        ) : null}
        {shop.city && country ? (
          <Box icon={MapPinIcon} title={t("contactBoxes.location")}>
            <a href={inert ? undefined : mapLink(shop.city, country)} {...external} className={BOX_LINK}>
              {shop.city}, {country}
            </a>
          </Box>
        ) : null}
        {about && shop.openingHours ? (
          <Box icon={ClockIcon} title={t("contactBoxes.hours")}>
            {shop.openingHours}
          </Box>
        ) : null}
        {about && shop.deliveryAreas ? (
          <Box icon={TruckIcon} title={ta("delivery")}>
            {shop.deliveryAreas}
          </Box>
        ) : null}
        {socials.length > 0 ? (
          <Box icon={Share2Icon} title={t("contactBoxes.social")}>
            <ul className="flex flex-wrap justify-center gap-2">
              {socials.map(({ network, handle }) => {
                const Icon = SOCIAL_ICON[network]
                return (
                  <li key={network}>
                    <a
                      href={inert ? undefined : socialUrl(network, handle)}
                      {...external}
                      aria-label={`${ta(`networks.${network}`)} ${ta("opensNewTab")}`}
                      className={cn(BOX_LINK, "min-w-11 justify-center")}
                    >
                      <Icon className="size-5" />
                    </a>
                  </li>
                )
              })}
            </ul>
          </Box>
        ) : null}
      </ul>
    </EmberPageFrame>
  )
}

/** The Bundles page inside the template's page frame (CLAUDE.md "Bundles"). */
export function EmberBundles({ shop, look, currency, products, deals, mode = "live" }: TemplateBundlesProps) {
  const t = useTranslations("TemplateShop.ember")
  return (
    <EmberPageFrame shop={shop} look={look} currency={currency} products={products} mode={mode} current="bundles" crumb={t("nav.bundles")} title={t("nav.bundles")}>
      <div className="pb-16">
        <BundlesView slug={shop.slug} currency={currency} deals={deals} whatsappNumber={shop.whatsappNumber} />
      </div>
    </EmberPageFrame>
  )
}
