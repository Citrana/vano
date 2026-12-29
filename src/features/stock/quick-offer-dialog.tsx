"use client"

import { useMutation } from "convex/react"
import { AlertTriangleIcon } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"
import { api } from "../../../convex/_generated/api"
import type { Currency } from "../../../convex/lib/money"
import { formatMoney } from "../../../convex/lib/money"
import { affectedProducts } from "../../../convex/lib/sales/active"
import { isSteep } from "../../../convex/lib/sales/discount"
import type { DiscountKind } from "../../../convex/lib/sales/validators"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog"
import { ChoiceGroup } from "@/features/shop-looks/editor/choice-group"
import { useErrorMessage } from "@/lib/use-error-message"
import { DiscountFields } from "../sales/discount-fields"
import { toDiscount } from "../sales/schemas"
import type { StockRow } from "./stock-columns"
import { buildQuickOffer, QUICK_DAYS, quickKinds } from "./quick-offer-logic"

/** "Put on sale": a quick offer on one or several products (`sales.create`, the Offers rules). */
export function QuickOfferDialog({
  open,
  onOpenChange,
  rows,
  currency,
  onDone,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  rows: readonly StockRow[]
  currency: Currency
  onDone?: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        {open ? <QuickOfferForm rows={rows} currency={currency} onDone={() => { onOpenChange(false); onDone?.() }} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function QuickOfferForm({ rows, currency, onDone }: { rows: readonly StockRow[]; currency: Currency; onDone: () => void }) {
  const t = useTranslations("Stock.quickOffer")
  const tc = useTranslations("Common")
  const locale = useLocale()
  const create = useMutation(api.sales.create)
  const errorMessage = useErrorMessage()
  const kinds = quickKinds(rows.length)
  const [kind, setKind] = useState<DiscountKind>("percent")
  const [value, setValue] = useState("")
  const [days, setDays] = useState<number>(QUICK_DAYS[1])
  const [steepOk, setSteepOk] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  const discount = toDiscount({ discountKind: kind, discountValue: value })
  const affected = discount ? affectedProducts({ discount, target: { kind: "products", productIds: rows.map((r) => r._id) } }, rows, currency) : []
  const steep = affected.some((a) => isSteep(a.product.price, a.price))
  // Every chosen product must get a lower price (the server refuses otherwise).
  const valid = discount !== null && affected.length === rows.length

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const offer = buildQuickOffer({ name: t("name"), kind, value, days, productIds: rows.map((r) => r._id), now: Date.now() })
    if (!offer || !valid) {
      setError(t("invalid"))
      return
    }
    setBusy(true)
    try {
      await create({ ...offer, steepConfirmed: steepOk })
      toast.success(t("done", { count: rows.length }))
      onDone()
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <DialogTitle>{t("title")}</DialogTitle>
      <DialogDescription>{rows.length === 1 ? rows[0].name : t("several", { count: rows.length })}</DialogDescription>
      <DiscountFields
        idPrefix="quick-offer"
        kinds={kinds}
        kind={kind}
        value={value}
        onKindChange={(k) => { setKind(k); setError(undefined); setSteepOk(false) }}
        onValueChange={(v) => { setValue(v); setError(undefined); setSteepOk(false) }}
        error={error}
        currency={currency}
      />
      <ChoiceGroup<string>
        label={t("duration")}
        value={String(days)}
        wrap
        onChange={(d) => setDays(Number(d))}
        options={QUICK_DAYS.map((d) => ({ value: String(d), label: t("days", { count: d }) }))}
      />
      {valid && rows.length === 1 && affected[0] ? (
        <p className="text-sm tabular-nums">
          <s className="mr-2 text-muted-foreground">{formatMoney(affected[0].product.price, currency, locale)}</s>
          <span className="font-semibold">{formatMoney(affected[0].price, currency, locale)}</span>
        </p>
      ) : null}
      {steep ? (
        <label className="flex items-start gap-3 rounded-lg border border-destructive/40 p-3 text-sm">
          <input type="checkbox" checked={steepOk} onChange={(e) => setSteepOk(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-[var(--ink)]" />
          <span>
            <span className="flex items-center gap-1.5 font-medium text-destructive">
              <AlertTriangleIcon className="size-4" aria-hidden />
              {t("steepTitle")}
            </span>
            {t("steepConfirm")}
          </span>
        </label>
      ) : null}
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>{tc("cancel")}</DialogClose>
        <Button type="submit" disabled={busy || !valid || (steep && !steepOk)}>
          {busy ? tc("saving") : t("submit")}
        </Button>
      </DialogFooter>
    </form>
  )
}
