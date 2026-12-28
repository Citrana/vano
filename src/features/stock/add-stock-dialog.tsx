"use client"

import { useMutation } from "convex/react"
import { useTranslations } from "next-intl"
import { MinusIcon, PlusIcon } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { cn } from "cn"
import { api } from "../../../convex/_generated/api"
import type { Id } from "../../../convex/_generated/dataModel"
import { PIECES_MAX } from "../../../convex/lib/stock"
import { NOTE_MAX } from "../../../convex/lib/stockPage"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog"
import { Field } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { RequiredFieldsHint } from "@/components/ui/required-fields-hint"
import { useErrorMessage } from "@/lib/use-error-message"
import { addPreview, cleanQuantity, NOTE_CHIPS, quantityOf, stepQuantity } from "./add-stock-logic"
import type { StockRow } from "./stock-columns"
import { StockProductPicker } from "./stock-product-picker"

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
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">{open ? <AddStockForm rows={rows} productId={productId} onDone={() => onOpenChange(false)} /> : null}</DialogContent>
    </Dialog>
  )
}

function AddStockForm({ rows, productId, onDone }: { rows: readonly StockRow[]; productId?: Id<"products">; onDone: () => void }) {
  const t = useTranslations("Stock.add")
  const tc = useTranslations("Common")
  const add = useMutation(api.stock.add)
  const errorMessage = useErrorMessage()
  const [picked, setPicked] = useState<string>(productId ?? "")
  const [quantity, setQuantity] = useState("")
  const [note, setNote] = useState("")
  const [errors, setErrors] = useState<{ form?: string }>({})
  const [added, setAdded] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const row = rows.find((r) => r._id === picked)
  const amount = quantityOf(quantity)
  const preview = row ? addPreview(row.left, amount) : null
  const canSubmit = preview !== null && !busy
  const startingStock = row !== undefined && row.left === null

  async function save(another: boolean) {
    if (!row || !preview) return
    setBusy(true)
    setErrors({})
    try {
      await add({ productId: row._id, quantity: amount, note: note.trim() || undefined })
      if (another) {
        setAdded(t("addedAnother", { count: amount, name: row.name }))
        setPicked("")
        setQuantity("")
        setNote("")
        requestAnimationFrame(() => document.getElementById("add-stock-product")?.focus())
      } else {
        toast.success(t("done", { count: amount, name: row.name }))
        onDone()
      }
    } catch (e) {
      setErrors({ form: errorMessage(e) })
    } finally {
      setBusy(false)
    }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    event.stopPropagation()
    if (canSubmit) void save(false)
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <DialogTitle>{t("title")}</DialogTitle>
      <DialogDescription>{t("body")}</DialogDescription>
      <RequiredFieldsHint />
      {added ? (
        <p role="status" className="rounded-md bg-muted px-3 py-2 text-sm">
          {added}
        </p>
      ) : null}
      <Field id="add-stock-product" label={t("product")} required>
        {(p) => (
          <StockProductPicker
            id={p.id}
            rows={rows}
            value={picked}
            disabled={productId !== undefined}
            onChange={(next) => {
              setPicked(next)
              setAdded(null)
            }}
            describedBy={p["aria-describedby"]}
          />
        )}
      </Field>
      <Field
        id="add-stock-quantity"
        label={startingStock ? t("startingStock") : t("quantity")}
        required
        help={startingStock ? t("startingStockHelp") : t("quantityHelp", { max: PIECES_MAX })}
      >
        {(p) => (
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="icon" aria-label={t("quantityDecrease")} onClick={() => setQuantity(stepQuantity(quantity, -1, row?.left ?? null))}>
              <MinusIcon />
            </Button>
            <Input
              {...p}
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="off"
              className="text-center tabular-nums"
              value={quantity}
              onChange={(e) => {
                setQuantity(cleanQuantity(e.target.value))
                setAdded(null)
              }}
            />
            <Button type="button" variant="outline" size="icon" aria-label={t("quantityIncrease")} onClick={() => setQuantity(stepQuantity(quantity, 1, row?.left ?? null))}>
              <PlusIcon />
            </Button>
          </div>
        )}
      </Field>
      <p aria-live="polite" className="-mt-2 min-h-5 text-sm font-medium tabular-nums">
        {preview
          ? preview.now === null
            ? t("previewNone", { added: amount, total: preview.total })
            : t("preview", { now: preview.now, added: amount, total: preview.total })
          : quantity !== "" && row
            ? <span className="font-normal text-destructive">{t("quantityInvalid", { max: PIECES_MAX })}</span>
            : null}
      </p>
      <Field id="add-stock-note" label={t("note")}>
        {(p) => (
          <>
            <Input {...p} value={note} maxLength={NOTE_MAX} placeholder={t("notePlaceholder")} onChange={(e) => setNote(e.target.value)} />
            <div className="flex flex-wrap gap-2">
              {NOTE_CHIPS.map((key) => {
                const text = t(`noteChips.${key}`)
                const on = note === text
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setNote(on ? "" : text)}
                    className={cn(
                      "min-h-9 rounded-full border px-3 text-xs font-medium focus-ring",
                      on ? "chip-selected" : "border-input bg-card hover:bg-muted",
                    )}
                  >
                    {text}
                  </button>
                )
              })}
            </div>
          </>
        )}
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
        {productId === undefined ? (
          <Button type="button" variant="outline" disabled={!canSubmit} onClick={() => void save(true)}>
            {t("submitAnother")}
          </Button>
        ) : null}
        <Button type="submit" disabled={!canSubmit}>
          {busy ? t("saving") : t("submit")}
        </Button>
      </DialogFooter>
    </form>
  )
}
