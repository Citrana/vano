"use client"

import { useMutation, useQuery } from "convex/react"
import { useLocale, useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"
import { api } from "../../../convex/_generated/api"
import { parseRate } from "../../../convex/lib/currencyChange"
import { formatMoney, type Currency } from "../../../convex/lib/money"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { useErrorMessage } from "@/lib/use-error-message"

/**
 * The confirmation for a currency switch: says exactly what changes and
 * what doesn't, and offers an optional conversion at a rate the seller
 * types, with a preview from the server's own rules.
 */
export function CurrencyChangeDialog({ from, to, onClose }: { from: Currency; to: Currency; onClose: () => void }) {
  const t = useTranslations("CurrencyChange")
  const short = useTranslations("CurrencyChange.short")
  const locale = useLocale()
  const errorMessage = useErrorMessage()
  const change = useMutation(api.shopCurrency.change)
  const [convert, setConvert] = useState(false)
  const [rateText, setRateText] = useState("")
  const [pending, setPending] = useState(false)

  const rate = convert ? parseRate(rateText) : null
  const preview = useQuery(api.shopCurrency.preview, rate !== null ? { currency: to, rate } : "skip")
  const blocked = convert && (rate === null || preview === undefined || preview.tooHigh)

  async function confirm() {
    setPending(true)
    try {
      await change({ currency: to, expectedCurrency: from, rate: convert && rate !== null ? rate : undefined })
      toast.success(t("done", { currency: short(to) }))
      onClose()
    } catch (error) {
      toast.error(errorMessage(error))
      setPending(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => (!open && !pending ? onClose() : undefined)}>
      <DialogContent>
        <DialogTitle>{t("dialog.title", { from: short(from), to: short(to) })}</DialogTitle>
        <DialogDescription>{t("dialog.intro", { to: short(to) })}</DialogDescription>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          <li>{t("dialog.changes.shop", { to: short(to) })}</li>
          <li>{t("dialog.changes.offers")}</li>
          <li>{t("dialog.keeps.sales", { from: short(from) })}</li>
        </ul>

        <label className="flex min-h-11 items-start gap-3 rounded-md border p-3 text-sm">
          <Checkbox checked={convert} onCheckedChange={(checked) => setConvert(checked === true)} className="mt-0.5" />
          <span className="flex flex-col gap-0.5">
            <span className="font-medium">{t("dialog.convert")}</span>
            <span className="text-muted-foreground">
              {convert ? t("dialog.convertOn") : t("dialog.convertOff", { to: short(to) })}
            </span>
          </span>
        </label>

        {convert ? (
          <div className="flex flex-col gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">{t("dialog.rate", { from: short(from), to: short(to) })}</span>
              <div className="flex items-center gap-2">
                <span className="text-sm tabular-nums">1 {short(from)} =</span>
                <Input
                  inputMode="decimal"
                  autoComplete="off"
                  value={rateText}
                  onChange={(e) => setRateText(e.target.value)}
                  aria-invalid={rateText !== "" && rate === null}
                  className="max-w-32 tabular-nums"
                />
                <span className="text-sm">{short(to)}</span>
              </div>
              {rateText !== "" && rate === null ? (
                <span className="text-xs text-destructive">{t("dialog.rateInvalid")}</span>
              ) : null}
            </label>
            {preview ? (
              <div className="flex flex-col gap-2" aria-live="polite">
                {preview.tooHigh ? <p className="text-sm text-destructive">{t("dialog.tooHigh")}</p> : null}
                <ul className="divide-y rounded-lg border text-sm">
                  {preview.sample.map((p) => (
                    <li key={p.name} className="flex items-center justify-between gap-3 px-3 py-2">
                      <span className="min-w-0 truncate">{p.name}</span>
                      <span className="shrink-0 tabular-nums">
                        {formatMoney(p.from, from, locale)} → {p.to === null ? "—" : formatMoney(p.to, to, locale)}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-muted-foreground">
                  {t("dialog.counts", { products: preview.products, offers: preview.sales, codes: preview.codes })}
                </p>
              </div>
            ) : null}
          </div>
        ) : (
          <p className="rounded-md bg-muted p-3 text-sm">{t("dialog.warnSame", { from: short(from), to: short(to) })}</p>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            {t("dialog.cancel")}
          </Button>
          <Button onClick={confirm} disabled={pending || blocked}>
            {t("dialog.confirm", { to: short(to) })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
