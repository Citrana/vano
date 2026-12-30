"use client"

import { QrCodeIcon } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { buttonVariants } from "@/components/ui/button"
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

/** Settings → Shop entry to the QR code page (the page itself needs `ownShop.manage`, like Settings → Shop). */
export function QrSettingsCard() {
  const t = useTranslations("ShopQr.card")
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <QrCodeIcon className="size-5" aria-hidden />
          {t("title")}
        </CardTitle>
        <CardDescription>{t("body")}</CardDescription>
      </CardHeader>
      <Link href="/dashboard/settings/shop/qr" className={buttonVariants({ variant: "outline", className: "w-full sm:w-fit" })}>
        {t("open")}
      </Link>
    </Card>
  )
}
