"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useMutation, useQuery } from "convex/react"
import { CornerUpLeftIcon, ImageIcon, LockIcon, PencilIcon, Undo2Icon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useId, useState } from "react"
import { Controller, useForm } from "react-hook-form"
import { toast } from "sonner"
import { api } from "../../../convex/_generated/api"
import { minorToInput, parseMoneyToMinor } from "../../../convex/lib/money"
import { recordTotals } from "../../../convex/lib/salesRecords/pricing"
import { refundProblem } from "../../../convex/lib/salesRecords/rules"
import { formatWhatsapp } from "../../../convex/lib/phone"
import { LoadingState } from "@/components/states/states"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog"
import { Field } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { MoneyInput } from "@/components/ui/money-input"
import { DetailItem, DetailList } from "@/components/data-table/detail-list"
import { StatusTag } from "@/components/data-table/status-tag"
import { fromLocalInput, toLocalInput } from "@/lib/local-time"
import { useErrorMessage } from "@/lib/use-error-message"
import { QuantityField } from "./record-sale-dialog"
import { useHistoryNow } from "./use-history-now"
import { clock, editSchema, priceOf, type EditFormValues } from "./schemas"
import { useRecordLabels } from "./use-record-labels"
import { useColorLabel } from "@/lib/use-color-label"

type Details = NonNullable<ReturnType<typeof useQuery<typeof api.salesRecords.get>>>

/** One sale in the Sales page drawer: the snapshot, then Edit and Reverse. */
export function SaleDetails({ recordId }: { recordId: string }) {
  const t = useTranslations("SalesRecords")
  const now = useHistoryNow()
  const sale = useQuery(api.salesRecords.get, { recordId, now })
  if (sale === undefined) return <LoadingState />
  if (sale === null) return <p className="text-sm text-muted-foreground">{t("details.notFound")}</p>
  return (
    <>
      <SaleSummary sale={sale} />
      <SaleActionsFor sale={sale} />
    </>
  )
}

/** Edit / Return / Reverse for a sale, loaded by id (the expanded Sales row). */
export function SaleActions({ recordId }: { recordId: string }) {
  const now = useHistoryNow()
  const sale = useQuery(api.salesRecords.get, { recordId, now })
  if (!sale) return null
  return <SaleActionsFor sale={sale} />
}

function SaleActionsFor({ sale }: { sale: Details }) {
  const t = useTranslations("SalesRecords")
  const [editing, setEditing] = useState(false)
  const [reversing, setReversing] = useState(false)
  const [refunding, setRefunding] = useState(false)
  return (
    <>
      {sale.status === "recorded" ? (
        <div className="flex flex-wrap gap-2">
          {sale.refundedQuantity === 0 ? (
            <Button variant="outline" onClick={() => setEditing(true)}>
              <PencilIcon /> {t("details.edit")}
            </Button>
          ) : null}
          {sale.canRefund ? (
            sale.netQuantity > 0 ? (
              <Button variant="outline" onClick={() => setRefunding(true)}>
                <CornerUpLeftIcon /> {t("details.refund")}
              </Button>
            ) : null
          ) : (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <LockIcon className="size-3.5" aria-hidden /> {t("details.refundLocked")}
            </p>
          )}
          <Button variant="ghost" onClick={() => setReversing(true)}>
            <Undo2Icon /> {t("details.reverse")}
          </Button>
        </div>
      ) : null}
      {editing ? <EditSaleDialog sale={sale} onClose={() => setEditing(false)} /> : null}
      <ReverseSaleDialog sale={sale} open={reversing} onOpenChange={setReversing} />
      {refunding ? <RefundDialog sale={sale} onClose={() => setRefunding(false)} /> : null}
    </>
  )
}

function SaleSummary({ sale }: { sale: Details }) {
  const t = useTranslations("SalesRecords")
  const labels = useRecordLabels(sale.currency, sale.timeZone)
  const colorName = useColorLabel()
  const options = [sale.size, sale.color ? colorName(sale.color) : ""].filter(Boolean).join(" · ")
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <div className="size-16 shrink-0 overflow-hidden rounded-lg bg-muted">
          {sale.photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- Convex storage URL
            <img src={sale.photoUrl} alt="" className="size-full object-cover" />
          ) : (
            <div className="flex size-full items-center justify-center text-muted-foreground">
              <ImageIcon className="size-5" aria-hidden />
            </div>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <p className="truncate font-semibold">{sale.productName}</p>
          <StatusTag kind="salesRecord" status={sale.status} />
        </div>
      </div>
      {!sale.productExists ? <p className="text-xs text-muted-foreground">{t("details.productDeleted")}</p> : null}
      {sale.status === "reversed" && sale.reversedAt !== null ? (
        <p className="text-sm text-muted-foreground">{t("details.reversedOn", { date: labels.dateTime(sale.reversedAt) })}</p>
      ) : null}
      <DetailList>
        <DetailItem label={t("details.total")}>
          <span className="text-base font-bold tabular-nums">{labels.money(sale.total)}</span>
        </DetailItem>
        <DetailItem label={t("details.soldAt")}>{labels.dateTime(sale.soldAt)}</DetailItem>
        {sale.recordedBy !== null ? <DetailItem label={t("details.recordedBy")}>{sale.recordedBy}</DetailItem> : null}
        {sale.refundedQuantity > 0 ? (
          <DetailItem label={t("details.refunded")}>
            {t("details.refundedLine", { count: sale.refundedQuantity, amount: labels.money(sale.refundedAmount) })}
          </DetailItem>
        ) : null}
        {sale.refundedQuantity > 0 ? (
          <DetailItem label={t("details.kept")}>
            <span className="tabular-nums">
              {t("details.keptLine", { count: sale.netQuantity, total: labels.money(sale.netTotal) })}
            </span>
          </DetailItem>
        ) : null}
        <DetailItem label={t("details.quantity")}>{sale.quantity}</DetailItem>
        <DetailItem label={t("details.unitPrice")}>{labels.money(sale.finalUnitPrice)}</DetailItem>
        <DetailItem label={t("details.normalPrice")}>{labels.money(sale.normalUnitPrice)}</DetailItem>
        <DetailItem label={t("details.discount")}>{sale.discount > 0 ? labels.money(sale.discount) : t("details.none")}</DetailItem>
        <DetailItem label={t("details.offer")}>{labels.offer(sale.offer)}</DetailItem>
        {options ? <DetailItem label={t("details.options")}>{options}</DetailItem> : null}
        <DetailItem label={t("details.source")}>{t(`sources.${sale.source}`)}</DetailItem>
        <DetailItem label={t("details.customer")}>
          {sale.customerName || sale.customerPhone ? (
            <span className="flex flex-col">
              {sale.customerName ? <span>{sale.customerName}</span> : null}
              {sale.customerPhone ? (
                <a href={`tel:${sale.customerPhone}`} className="underline underline-offset-2 tabular-nums focus-ring">
                  {formatWhatsapp(sale.customerPhone)}
                </a>
              ) : null}
            </span>
          ) : (
            <span className="text-muted-foreground">{t("details.noCustomer")}</span>
          )}
        </DetailItem>
        {sale.note ? <DetailItem label={t("details.note")}>{sale.note}</DetailItem> : null}
      </DetailList>
      {sale.markedSoldOut ? <p className="text-xs text-muted-foreground">{t("details.markedSoldOut")}</p> : null}
    </div>
  )
}

/** Edit price / quantity / date, then a confirm step showing the new total. */
function EditSaleDialog({ sale, onClose }: { sale: Details; onClose: () => void }) {
  const t = useTranslations("SalesRecords")
  const tv = useTranslations("SalesRecords.validation")
  const tc = useTranslations("Common")
  const id = useId()
  const errorMessage = useErrorMessage()
  const update = useMutation(api.salesRecords.update)
  const labels = useRecordLabels(sale.currency, sale.timeZone)
  const [confirming, setConfirming] = useState<EditFormValues | null>(null)
  const [pending, setPending] = useState(false)
  const form = useForm<EditFormValues>({
    resolver: zodResolver(editSchema(tv, { timeZone: sale.timeZone, now: clock })),
    defaultValues: {
      price: minorToInput(sale.finalUnitPrice),
      quantity: sale.quantity,
      soldAt: toLocalInput(sale.soldAt, sale.timeZone),
    },
  })
  const { errors } = form.formState
  const newTotal = confirming
    ? recordTotals({ normalUnitPrice: sale.normalUnitPrice, finalUnitPrice: priceOf(confirming.price)!, quantity: confirming.quantity }).total
    : 0

  async function save(values: EditFormValues) {
    setPending(true)
    try {
      await update({
        recordId: sale._id,
        expectedVersion: sale.version,
        finalUnitPrice: priceOf(values.price)!,
        quantity: values.quantity,
        soldAt: fromLocalInput(values.soldAt, sale.timeZone)!,
      })
      toast.success(t("edit.saved"))
      onClose()
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        {confirming ? (
          <>
            <DialogTitle>{t("edit.confirmTitle")}</DialogTitle>
            <DialogDescription>{t("edit.confirmBody", { total: labels.money(newTotal) })}</DialogDescription>
            <DialogFooter>
              <Button variant="outline" onClick={() => setConfirming(null)} disabled={pending}>
                {t("edit.back")}
              </Button>
              <Button onClick={() => save(confirming)} disabled={pending}>
                {t("edit.save")}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={form.handleSubmit(setConfirming)} className="flex flex-col gap-4" noValidate>
            <DialogTitle>{t("edit.title")}</DialogTitle>
            <DialogDescription>{t("edit.body")}</DialogDescription>
            <Controller
              control={form.control}
              name="quantity"
              render={({ field }) => (
                <QuantityField
                  id={`${id}-qty`}
                  label={t("dialog.quantity")}
                  value={field.value}
                  onChange={field.onChange}
                  error={errors.quantity?.message}
                  decreaseLabel={t("dialog.decrease")}
                  increaseLabel={t("dialog.increase")}
                />
              )}
            />
            <Field id={`${id}-price`} label={t("dialog.finalPrice")} required error={errors.price?.message}>
              {(props) => <MoneyInput currency={sale.currency} {...props} {...form.register("price")} />}
            </Field>
            <Field
              id={`${id}-date`}
              label={t("dialog.soldAt")}
              required
              help={t("dialog.timeZoneNote", { zone: sale.timeZone })}
              error={errors.soldAt?.message}
            >
              {(props) => <Input type="datetime-local" {...props} {...form.register("soldAt")} />}
            </Field>
            <DialogFooter>
              <DialogClose render={<Button type="button" variant="outline" />}>{tc("cancel")}</DialogClose>
              <Button type="submit">{t("edit.save")}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

/** Reverse = kept and listed, out of the totals; the pieces it took go back to the product. */
function ReverseSaleDialog({ sale, open, onOpenChange }: { sale: Details; open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useTranslations("SalesRecords.reverse")
  const tc = useTranslations("Common")
  const errorMessage = useErrorMessage()
  const reverse = useMutation(api.salesRecords.reverse)
  const [pending, setPending] = useState(false)

  async function confirm() {
    setPending(true)
    try {
      await reverse({ recordId: sale._id, expectedVersion: sale.version })
      toast.success(t("done"))
      onOpenChange(false)
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>{t("title")}</DialogTitle>
        <DialogDescription>{t("body")}</DialogDescription>
        {sale.piecesTaken !== null && sale.productExists ? (
          <p className="text-sm">{t("piecesBack", { count: sale.piecesTaken })}</p>
        ) : null}
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>{tc("cancel")}</DialogClose>
          <Button variant="destructive" onClick={confirm} disabled={pending}>
            {t("confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/**
 * A return (Business): how many items came back, the money given back
 * (starts at what was paid for them) and whether the pieces go back to the
 * product's stock. The sale keeps its figures; totals count what is left.
 */
function RefundDialog({ sale, onClose }: { sale: Details; onClose: () => void }) {
  const t = useTranslations("SalesRecords.refund")
  const tv = useTranslations("SalesRecords.validation")
  const tc = useTranslations("Common")
  const id = useId()
  const errorMessage = useErrorMessage()
  const refund = useMutation(api.salesRecords.refund)
  const labels = useRecordLabels(sale.currency, sale.timeZone)
  const [pending, setPending] = useState(false)
  const [quantity, setQuantity] = useState(1)
  const [amount, setAmount] = useState(minorToInput(sale.finalUnitPrice))
  const [restock, setRestock] = useState(sale.piecesTaken !== null && sale.productExists)
  const minor = priceOrZero(amount)
  const problem = refundProblem({ quantity, amount: minor ?? -1 }, { remaining: sale.netQuantity, remainingTotal: sale.netTotal })

  async function save() {
    if (problem !== null || minor === null) return
    setPending(true)
    try {
      await refund({ recordId: sale._id, expectedVersion: sale.version, quantity, amount: minor, restock: restock && sale.piecesTaken !== null })
      toast.success(t("done"))
      onClose()
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogTitle>{t("title")}</DialogTitle>
        <DialogDescription>{t("body", { count: sale.netQuantity })}</DialogDescription>
        <QuantityField
          id={`${id}-qty`}
          label={t("quantity")}
          value={quantity}
          onChange={setQuantity}
          error={problem === "quantity" ? tv("quantity") : undefined}
          decreaseLabel={t("decrease")}
          increaseLabel={t("increase")}
          max={sale.netQuantity}
        />
        <Field id={`${id}-amount`} label={t("amount")} help={t("amountHint", { max: labels.money(sale.netTotal) })} error={problem === "amount" ? tv("price") : undefined}>
          {(props) => <MoneyInput currency={sale.currency} {...props} value={amount} onChange={(e) => setAmount(e.target.value)} />}
        </Field>
        {sale.piecesTaken !== null && sale.productExists ? (
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={restock} onChange={(e) => setRestock(e.target.checked)} className="size-4" />
            {t("restock")}
          </label>
        ) : null}
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>{tc("cancel")}</DialogClose>
          <Button onClick={save} disabled={pending || problem !== null}>
            {t("confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** A refund amount in minor units: 0 is fine (unlike a sale price), null while it isn't a number. */
function priceOrZero(text: string): number | null {
  if (text.trim() === "") return 0
  return parseMoneyToMinor(text)
}
