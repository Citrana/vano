"use client"

import Link from "next/link"
import { PencilIcon } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useMemo } from "react"
import { formatMoney, type Currency } from "../../../convex/lib/money"
import { formatWhatsapp } from "../../../convex/lib/phone"
import type { Customer } from "../../../convex/lib/salesRecords/customers"
import { DetailItem, DetailList } from "@/components/data-table/detail-list"
import { Button, buttonVariants } from "@/components/ui/button"

/**
 * What the Customers drawer shows for one customer: contact, the total they
 * spent (after returns), their purchases and the last time they bought.
 * Everything comes from the list row; the last purchase shows date and time
 * in the shop's time zone.
 */
export function CustomerDetails({
  customer,
  currency,
  timeZone,
  onEdit,
}: {
  customer: Customer | null
  currency: Currency
  timeZone: string
  /** Present only when the viewer may edit this customer. */
  onEdit?: () => void
}) {
  const t = useTranslations("Customers")
  const locale = useLocale()
  const when = useMemo(() => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone }), [locale, timeZone])
  if (customer === null) return <p className="text-sm text-muted-foreground">{t("details.notFound")}</p>
  return (
    <>
      <div className="flex flex-col gap-1">
        <p className="text-lg font-semibold break-words">{customer.name ?? t("noName")}</p>
        {customer.phone ? (
          <a href={`tel:${customer.phone}`} className="w-fit text-sm underline underline-offset-2 tabular-nums focus-ring">
            {formatWhatsapp(customer.phone)}
          </a>
        ) : null}
      </div>
      <div className="flex flex-col gap-1 rounded-lg border p-3">
        <span className="text-xs text-muted-foreground">{t("details.totalSpent")}</span>
        <span className="text-2xl font-bold tabular-nums">{formatMoney(customer.spent, currency, locale)}</span>
        <span className="text-xs text-muted-foreground">{t("ordersLine", { orders: customer.orders, items: customer.items })}</span>
      </div>
      <DetailList>
        <DetailItem label={t("details.lastPurchase")}>{when.format(customer.lastAt)}</DetailItem>
        <DetailItem label={t("details.lastProduct")}>{customer.lastProduct}</DetailItem>
      </DetailList>
      <div className="flex flex-wrap gap-2">
        {onEdit ? (
          <Button type="button" variant="outline" onClick={onEdit}>
            <PencilIcon aria-hidden /> {t("edit.button")}
          </Button>
        ) : null}
        {customer.name ? (
          <Link href={`/dashboard/sales?q=${encodeURIComponent(customer.name)}`} className={buttonVariants({ variant: "ghost" })}>
            {t("details.viewSales")}
          </Link>
        ) : null}
      </div>
    </>
  )
}
