"use client"

import { useMutation, useQuery } from "convex/react"
import { MinusIcon, PlusIcon } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"
import { api } from "../../../convex/_generated/api"
import type { Id } from "../../../convex/_generated/dataModel"
import { formatMoney } from "../../../convex/lib/money"
import { SALE_SOURCES, type SaleSource } from "../../../convex/lib/salesRecords/validators"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { useColorLabel } from "@/lib/use-color-label"
import { useErrorMessage } from "@/lib/use-error-message"

type Pick = { productId: Id<"products">; size?: string; color?: string }

/**
 * Records a bundle sale (CLAUDE.md "Bundles"): pick the items the customer
 * took; the server prices them with the bundle (`bundleRecords.quote`),
 * and "Record" makes one sale per item (stock goes down per item). The
 * price is never typed here: it is the bundle's.
 */
export function RecordBundleDialog({ bundleId, onClose }: { bundleId: string; onClose: () => void }) {
  const t = useTranslations("Bundles.record")
  const ts = useTranslations("SalesRecords")
  const tc = useTranslations("Common")
  const locale = useLocale()
  const colorName = useColorLabel()
  const errorMessage = useErrorMessage()
  const id = bundleId as Id<"bundles">
  const options = useQuery(api.bundleRecords.options, { bundleId: id })
  const record = useMutation(api.bundleRecords.record)
  const [picks, setPicks] = useState<Pick[]>([])
  const [choice, setChoice] = useState<Record<string, { size?: string; color?: string }>>({})
  const [source, setSource] = useState<SaleSource>("whatsapp")
  const [customerName, setCustomerName] = useState("")
  const [customerPhone, setCustomerPhone] = useState("")
  const [saving, setSaving] = useState(false)
  const quote = useQuery(api.bundleRecords.quote, picks.length > 0 ? { bundleId: id, items: picks } : "skip")
  const money = (minor: number) => (options ? formatMoney(minor, options.currency, locale) : "")
  const count = (pid: string) => picks.filter((p) => p.productId === pid).length

  async function submit() {
    setSaving(true)
    try {
      await record({
        bundleId: id,
        items: picks,
        source,
        soldAt: Date.now(),
        customerName: customerName.trim() || undefined,
        customerPhone: customerPhone.trim() || undefined,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      })
      toast.success(t("recorded"))
      onClose()
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  const note =
    quote === undefined || quote === null
      ? options
        ? t("addMore", { missing: options.bundle.quantity })
        : null
      : quote.ok
        ? quote.hint === "applied"
          ? t("applied", { saving: money(quote.saving) })
          : quote.hint === "addMore"
            ? t("addMore", { missing: quote.missing })
            : t("noSaving")
        : t(`problems.${quote.problem}`)

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto">
        <DialogTitle>{t("title")}</DialogTitle>
        <DialogDescription>
          {options ? t("intro", { name: options.bundle.name, count: options.bundle.quantity, price: money(options.bundle.price) }) : null}
        </DialogDescription>
        {options === undefined ? null : (
          <div className="flex flex-col gap-4">
            <ul className="flex flex-col gap-2">
              {options.products.map((p) => {
                const c = choice[p._id] ?? {}
                const ready = (p.sizes.length === 0 || c.size) && (p.colors.length === 0 || c.color)
                const n = count(p._id)
                return (
                  <li key={p._id} className="flex flex-wrap items-center gap-2 rounded-lg border p-2">
                    <span className="min-w-0 flex-1 truncate text-sm">
                      {p.name} <span className="text-muted-foreground tabular-nums">{money(p.unit)}</span>
                    </span>
                    {p.sizes.length > 0 ? (
                      <NativeSelect
                        aria-label={ts("dialog.size")}
                        className="h-9 w-auto min-w-20"
                        value={c.size ?? ""}
                        onChange={(e) => setChoice((all) => ({ ...all, [p._id]: { ...all[p._id], size: e.target.value || undefined } }))}
                      >
                        <option value="">{ts("dialog.size")}</option>
                        {p.sizes.map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </NativeSelect>
                    ) : null}
                    {p.colors.length > 0 ? (
                      <NativeSelect
                        aria-label={ts("dialog.color")}
                        className="h-9 w-auto min-w-24"
                        value={c.color ?? ""}
                        onChange={(e) => setChoice((all) => ({ ...all, [p._id]: { ...all[p._id], color: e.target.value || undefined } }))}
                      >
                        <option value="">{ts("dialog.color")}</option>
                        {p.colors.map((k) => (
                          <option key={k} value={k}>
                            {colorName(k)}
                          </option>
                        ))}
                      </NativeSelect>
                    ) : null}
                    {n > 0 ? (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="size-11"
                          aria-label={t("remove", { name: p.name })}
                          onClick={() =>
                            setPicks((all) => {
                              const at = all.map((x) => x.productId).lastIndexOf(p._id)
                              return all.filter((_, i) => i !== at)
                            })
                          }
                        >
                          <MinusIcon />
                        </Button>
                        <span className="min-w-5 text-center text-sm font-semibold tabular-nums">{n}</span>
                      </>
                    ) : null}
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="size-11"
                      disabled={!ready || (p.left !== null && n >= p.left)}
                      aria-label={t("add", { name: p.name })}
                      onClick={() => setPicks((all) => [...all, { productId: p._id, ...c }])}
                    >
                      <PlusIcon />
                    </Button>
                  </li>
                )
              })}
            </ul>
            <p role="status" aria-live="polite" className="text-sm font-medium">
              {note}
            </p>
            {quote?.ok ? (
              <p className="flex items-baseline justify-between text-sm">
                <span className="text-muted-foreground">{t("total")}</span>
                <span className="text-lg font-bold tabular-nums">{money(quote.total)}</span>
              </p>
            ) : null}
            <NativeSelect aria-label={ts("dialog.source")} value={source} onChange={(e) => setSource(e.target.value as SaleSource)}>
              {SALE_SOURCES.map((s) => (
                <option key={s} value={s}>
                  {ts(`sources.${s}`)}
                </option>
              ))}
            </NativeSelect>
            <div className="grid gap-2 sm:grid-cols-2">
              <Input aria-label={ts("dialog.customerName")} placeholder={ts("dialog.customerName")} value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
              <Input aria-label={ts("dialog.customerPhone")} placeholder={ts("dialog.customerPhone")} value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} />
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {tc("cancel")}
          </Button>
          <Button disabled={saving || !quote?.ok} onClick={submit}>
            {saving ? tc("saving") : t("confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
