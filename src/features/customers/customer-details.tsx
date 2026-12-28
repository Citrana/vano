"use client"

import { useQuery } from "convex/react"
import { PencilIcon } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import Link from "next/link"
import { useMemo } from "react"
import { api } from "../../../convex/_generated/api"
import type { Id } from "../../../convex/_generated/dataModel"
import { colorBackground } from "../../../convex/lib/colors"
import { formatMoney, type Currency } from "../../../convex/lib/money"
import { formatWhatsapp } from "../../../convex/lib/phone"
import type { Customer } from "../../../convex/lib/salesRecords/customers"
import type { Tally } from "../../../convex/lib/salesRecords/customerInsights"
import { LoadingState } from "@/components/states/states"
import { Button, buttonVariants } from "@/components/ui/button"
import { useColorLabel } from "@/lib/use-color-label"
import { CustomerNote } from "./customer-note"

/**
 * The Customers side panel (same drawer as Products): contact, total spent
 * per currency, "Usually buys", every purchase line and a private note.
 * Everything beyond name and phone needs `ownCustomers.manage` (owner and
 * Managers); other roles see the contact only.
 */
export function CustomerDetails({
  customer,
  timeZone,
  canInsights,
  onEdit,
}: {
  customer: Customer | null
  timeZone: string
  canInsights: boolean
  /** Present only when the viewer may edit this customer. */
  onEdit?: () => void
}) {
  const t = useTranslations("Customers")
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
      <div className="flex flex-wrap gap-2">
        {onEdit ? (
          <Button type="button" variant="outline" onClick={onEdit}>
            <PencilIcon aria-hidden /> {t("edit.button")}
          </Button>
        ) : null}
        {canInsights && customer.name ? (
          <Link href={`/dashboard/sales?q=${encodeURIComponent(customer.name)}`} className={buttonVariants({ variant: "ghost" })}>
            {t("details.viewSales")}
          </Link>
        ) : null}
      </div>
      {canInsights && customer.customerId ? <Insights customerId={customer.customerId as Id<"customers">} timeZone={timeZone} /> : null}
    </>
  )
}

function Insights({ customerId, timeZone }: { customerId: Id<"customers">; timeZone: string }) {
  const t = useTranslations("Customers")
  const tc = useTranslations("Categories")
  const locale = useLocale()
  const colorLabel = useColorLabel()
  const data = useQuery(api.customers.details, { customerId })
  const day = useMemo(() => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone }), [locale, timeZone])
  if (data === undefined) return <LoadingState />
  const category = (key: string) => tc(key as never)
  const tallies = (list: readonly Tally[], label: (v: string) => string) =>
    list.map((x) => `${label(x.value)} ×${x.count}`).join(", ")
  return (
    <>
      <section className="flex flex-col gap-2 rounded-lg border p-3" aria-label={t("details.totalSpent")}>
        <span className="text-xs text-muted-foreground">{t("details.totalSpent")}</span>
        {data.byCurrency.length === 0 ? <span className="text-sm text-muted-foreground">—</span> : null}
        {data.byCurrency.map((c) => (
          <div key={c.currency} className="flex flex-col">
            <span className="text-2xl font-bold tabular-nums">{formatMoney(c.spent, c.currency as Currency, locale)}</span>
            <span className="text-xs text-muted-foreground">{t("ordersLine", { orders: c.purchases, items: c.items })}</span>
          </div>
        ))}
      </section>

      {data.byCurrency.some((c) => c.usually) ? (
        <section className="flex flex-col gap-3" aria-labelledby="usually-buys">
          <h3 id="usually-buys" className="text-sm font-semibold">{t("usually.title")}</h3>
          {data.byCurrency.map((c) =>
            c.usually ? (
              <dl key={c.currency} className="flex flex-col gap-2 text-sm">
                {c.usually.colors.length > 0 ? (
                  <UsuallyRow label={t("usually.colors")}>{tallies(c.usually.colors, colorLabel)}</UsuallyRow>
                ) : null}
                {c.usually.categories.length > 0 ? (
                  <UsuallyRow label={t("usually.categories")}>{tallies(c.usually.categories, category)}</UsuallyRow>
                ) : null}
                {c.usually.sizes.length > 0 ? (
                  <UsuallyRow label={t("usually.sizes")}>
                    {c.usually.sizes.map((g) => `${category(g.category)}: ${tallies(g.sizes, (s) => s)}`).join(" · ")}
                  </UsuallyRow>
                ) : null}
                <UsuallyRow label={t("usually.spend")}>{formatMoney(c.usually.typicalSpend, c.currency as Currency, locale)}</UsuallyRow>
              </dl>
            ) : null,
          )}
        </section>
      ) : null}

      <section className="flex flex-col gap-2" aria-labelledby="purchases">
        <h3 id="purchases" className="text-sm font-semibold">{t("purchases.title")}</h3>
        {data.truncated ? <p className="text-xs text-muted-foreground">{t("truncated")}</p> : null}
        <ul className="flex flex-col divide-y rounded-lg border">
          {data.lines.map((l) => {
            const dot = l.color ? colorBackground(l.color) : null
            return (
              <li key={l._id} className="flex items-start justify-between gap-3 p-3 text-sm">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="font-medium break-words">{l.productName}</span>
                  <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                    {l.quantity > 1 ? <span>×{l.quantity}</span> : null}
                    {l.size ? <span>{t("purchases.size", { size: l.size })}</span> : null}
                    {l.color ? (
                      <span className="inline-flex items-center gap-1">
                        {dot ? <span aria-hidden className="size-3 rounded-full border" style={{ background: dot }} /> : null}
                        {colorLabel(l.color)}
                      </span>
                    ) : null}
                    <span>{day.format(l.soldAt)}</span>
                  </span>
                </div>
                <span className="shrink-0 tabular-nums">{formatMoney(l.total, l.currency as Currency, locale)}</span>
              </li>
            )
          })}
        </ul>
      </section>

      <CustomerNote key={`${customerId}:${data.note}`} customerId={customerId} note={data.note} />
    </>
  )
}

function UsuallyRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  )
}
