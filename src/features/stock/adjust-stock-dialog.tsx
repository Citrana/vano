"use client"

import { useMutation } from "convex/react"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"
import { api } from "../../../convex/_generated/api"
import { PIECES_MAX } from "../../../convex/lib/stock"
import { adjustProblem, cleanShortText, REASON_MAX } from "../../../convex/lib/stockPage"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog"
import { Field } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { RequiredFieldsHint } from "@/components/ui/required-fields-hint"
import { useErrorMessage } from "@/lib/use-error-message"
import type { StockRow } from "./stock-columns"

/** "Adjust stock": set the correct count (never below zero) with a short reason (`stock.adjust`). */
export function AdjustStockDialog({ row, open, onOpenChange }: { row: StockRow; open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>{open ? <AdjustForm row={row} onDone={() => onOpenChange(false)} /> : null}</DialogContent>
    </Dialog>
  )
}

function AdjustForm({ row, onDone }: { row: StockRow; onDone: () => void }) {
  const t = useTranslations("Stock.adjust")
  const tc = useTranslations("Common")
  const adjust = useMutation(api.stock.adjust)
  const errorMessage = useErrorMessage()
  const [count, setCount] = useState(row.left === null ? "" : String(row.left))
  const [reason, setReason] = useState("")
  const [errors, setErrors] = useState<{ count?: string; reason?: string; form?: string }>({})
  const [busy, setBusy] = useState(false)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    event.stopPropagation()
    const value = count.trim() === "" ? Number.NaN : Number(count)
    const next: typeof errors = {}
    if (adjustProblem(value) !== null) next.count = t("countInvalid")
    if (cleanShortText(reason) === null) next.reason = t("reasonRequired")
    setErrors(next)
    if (next.count || next.reason) return
    setBusy(true)
    try {
      await adjust({ productId: row._id, count: value, reason })
      toast.success(t("done", { name: row.name, count: value }))
      onDone()
    } catch (e) {
      setErrors({ form: errorMessage(e) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <DialogTitle>{t("title", { name: row.name })}</DialogTitle>
      <DialogDescription>{t("body")}</DialogDescription>
      <RequiredFieldsHint />
      <Field id="adjust-stock-count" label={t("count")} required error={errors.count}>
        {(p) => <Input {...p} type="number" inputMode="numeric" min={0} max={PIECES_MAX} step={1} value={count} onChange={(e) => setCount(e.target.value)} />}
      </Field>
      <Field id="adjust-stock-reason" label={t("reason")} required error={errors.reason}>
        {(p) => <Input {...p} value={reason} maxLength={REASON_MAX} placeholder={t("reasonPlaceholder")} onChange={(e) => setReason(e.target.value)} />}
      </Field>
      {errors.form ? (
        <p role="alert" className="text-sm text-destructive">
          {errors.form}
        </p>
      ) : null}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          {tc("cancel")}
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? t("saving") : t("submit")}
        </Button>
      </DialogFooter>
    </form>
  )
}
