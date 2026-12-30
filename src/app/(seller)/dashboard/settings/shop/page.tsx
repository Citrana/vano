"use client"

import { useMutation, useQuery } from "convex/react"
import { useTranslations } from "next-intl"
import { toast } from "sonner"
import { api } from "../../../../../../convex/_generated/api"
import { PageTitle } from "@/components/shell/page-title"
import { LoadingState } from "@/components/states/states"
import { ChangeRequestHistory } from "@/features/change-requests/change-request-history"
import { ProtectedField } from "@/features/change-requests/protected-field"
import { SupportAccessCard } from "@/features/assisted/support-access-card"
import { EmailPreferencesCard } from "@/features/email-preferences/email-preferences-card"
import { QrSettingsCard } from "@/features/shop-qr/qr-settings-card"
import { CurrencyCard } from "@/features/shop/currency-card"
import { ShopForm } from "@/features/shop/shop-form"

export default function SettingsPage() {
  const t = useTranslations("Seller")
  const tf = useTranslations("ShopForm")
  const shop = useQuery(api.shops.myShop, {})
  const update = useMutation(api.shops.update)
  const viewer = useQuery(api.users.viewer, {})
  // Shopvano support sets the name, link and number when it creates the shop, never later.
  const supporting = viewer?.shop?.role === "support"
  const suspended = shop?.status === "suspended"

  if (shop === undefined) return <LoadingState />
  if (shop === null) return null

  const labels = { name: tf("name"), slug: tf("slug"), whatsapp: tf("whatsapp") } as const
  const current = { name: shop.name, slug: shop.slug, whatsapp: shop.whatsappNumber } as const

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <PageTitle title={t("settings")} />
      <ShopForm
        key={shop._id}
        mode="edit"
        initialLogoUrl={shop.logoUrl}
        currencyLocked
        protectedField={(field) => (
          <ProtectedField
            field={field}
            label={labels[field]}
            current={current[field]}
            country={shop.country}
            disabled={suspended || supporting}
          />
        )}
        initial={{
          name: shop.name,
          slug: shop.slug,
          currency: shop.currency,
          language: shop.language,
          description: shop.description ?? "",
          whatsappNumber: shop.whatsappNumber,
          city: shop.city,
          country: shop.country,
          timeZone: shop.timeZone ?? "",
          logoId: shop.logoId,
          mixProducts: shop.mixProducts !== false,
          openingHours: shop.openingHours ?? "",
          deliveryAreas: shop.deliveryAreas ?? "",
          instagram: shop.socials?.instagram ?? "",
          tiktok: shop.socials?.tiktok ?? "",
          facebook: shop.socials?.facebook ?? "",
        }}
        onSubmit={async (values) => {
          // Name, link and WhatsApp number only change through a request: not sent.
          await update({
            currency: values.currency,
            language: values.language,
            description: values.description,
            city: values.city,
            country: values.country,
            logoId: values.logoId,
            openingHours: values.openingHours,
            deliveryAreas: values.deliveryAreas,
            socials: values.socials,
            timeZone: values.timeZone,
            mixProducts: values.mixProducts,
          })
          toast.success(tf("saved"))
        }}
      />
      <CurrencyCard currency={shop.currency} disabled={suspended} />
      <QrSettingsCard />
      <SupportAccessCard disabled={suspended} />
      <EmailPreferencesCard />
      <ChangeRequestHistory />
    </div>
  )
}
