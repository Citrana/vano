"use client"

import { useTranslations } from "next-intl"
import { formatWhatsapp } from "../../../convex/lib/phone"
import { Button } from "@/components/ui/button"
import { SaleActions } from "./sale-details"
import type { SaleRecordRow } from "./sale-columns"

/**
 * What the table leaves out, under an opened row: source, who recorded it
 * (Business) and the customer (only with `ownCustomers.view`), then Edit /
 * Return / Reverse and a link to the full details drawer.
 */
export function SaleRowDetail({ row, canSeeWho, canSeeCustomers, onOpenDetails }: {
  row: SaleRecordRow
  canSeeWho: boolean
  canSeeCustomers: boolean
  onOpenDetails: () => void
}) {
  const t = useTranslations("SalesRecords")
  return (
    <div className="flex flex-col gap-3 text-sm">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
        <Item label={t("details.source")}>{t(`sources.${row.source}`)}</Item>
        {canSeeWho ? <Item label={t("details.recordedBy")}>{row.recordedBy ?? "—"}</Item> : null}
        {canSeeCustomers ? (
          <Item label={t("details.customer")}>
            {row.customerName || row.customerPhone ? (
              <span className="flex flex-col">
                {row.customerName ? <span>{row.customerName}</span> : null}
                {row.customerPhone ? (
                  <a href={`tel:${row.customerPhone}`} className="underline underline-offset-2 tabular-nums focus-ring">
                    {formatWhatsapp(row.customerPhone)}
                  </a>
                ) : null}
              </span>
            ) : (
              <span className="text-muted-foreground">{t("details.noCustomer")}</span>
            )}
          </Item>
        ) : null}
      </dl>
      <div className="flex flex-wrap items-center gap-2">
        <SaleActions recordId={row._id} />
        <Button variant="ghost" onClick={onOpenDetails}>
          {t("row.fullDetails")}
        </Button>
      </div>
    </div>
  )
}

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  )
}
