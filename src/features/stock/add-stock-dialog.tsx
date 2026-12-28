"use client"

import { useMutation } from "convex/react"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"
import { api } from "../../../convex/_generated/api"
import type { Id } from "../../../convex/_generated/dataModel"
import { PIECES_MAX } from "../../../convex/lib/stock"
import { addProblem, NOTE_MAX } from "../../../convex/lib/stockPage"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog"
import { Field } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { RequiredFieldsHint } from "@/components/ui/required-fields-hint"
import { useErrorMessage } from "@/lib/use-error-message"
import type { StockRow } from "./stock-columns"

/** "Add stock": a product, a quantity and an optional note (`stock.add`). `productId` fixes the product. */
export function AddStockDialog({
  open,
  onOpenChange,
  rows,
  productId,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  rows: readonly StockRow[]
  productId?: Id<"products">
}) {
  // Remount on open so every opening starts empty.
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>{open ? <AddStockForm rows={rows} productId={productId} onDone={() => onOpenChange(false)} /> : null}</DialogContent>
    </Dialog>
  )
}

function AddStockForm({ rows, productId, onDone }: { rows: readonly StockRow[]; productId?: Id<"products">; onDone: () => void }) {
  const t = useTranslations("Stock.add")
  const tc = useTranslations("Common")
  const te = useTranslations("Errors")
  const add = useMutation(api.stock.add)
  const errorMessage = useErrorMessage()
  const [picked, setPicked] = useState<string>(productId ?? "")
  const [quantity, setQuantity] = useState("")
  const [note, setNote] = useState("")
  const [errors, setErrors] = useState<{ product?: string; quantity?: string; form?: string }>({})
  const [busy, setBusy] = useState(false)
  const row = rows.find((r) => r._id === picked)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    event.stopPropagation()
    const amount = quantity.trim() === "" ? Number.NaN : Number(quantity)
    const next: typeof errors = {}
    if (!row) next.product = te("NOT_FOUND")
    if (addProblem(amount, row?.left ?? 0) !== null) next.quantity = t("quantityInvalid", { max: PIECES_MAX })
    setErrors(next)
    if (next.product || next.quantity || !row) return
    setBusy(true)
    try {
      await add({ productId: row._id, quantity: amount, note: note.trim() || undefined })
      toast.success(t("done", { count: amount, name: row.name }))
      onDone()
    } catch (e) {
      setErrors({ form: errorMessage(e) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <DialogTitle>{t("title")}</DialogTitle>
      <DialogDescription>{t("body")}</DialogDescription>
      <RequiredFieldsHint />
      <Field id="add-stock-product" label={t("product")} required error={errors.product}>
        {(p) => (
          <NativeSelect {...p} value={picked} disabled={productId !== undefined} onChange={(e) => setPicked(e.target.value)}>
            <option value="">{t("pick")}</option>
            {rows.map((r) => (
              <option key={r._id} value={r._id}>
                {r.name}
                {r.left !== null ? ` (${t("current", { count: r.left })})` : ""}
              </option>
            ))}
          </NativeSelect>
        )}
      </Field>
      <Field id="add-stock-quantity" label={t("quantity")} required error={errors.quantity}>
        {(p) => (
          <Input {...p} type="number" inputMode="numeric" min={1} max={PIECES_MAX} step={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} />
        )}
      </Field>
      <Field id="add-stock-note" label={t("note")}>
        {(p) => <Input {...p} value={note} maxLength={NOTE_MAX} placeholder={t("notePlaceholder")} onChange={(e) => setNote(e.target.value)} />}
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
