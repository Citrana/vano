"use client"

import { useMutation, useQuery } from "convex/react"
import { PlusIcon, SlidersHorizontalIcon } from "lucide-react"
import Link from "next/link"
import { useFormatter, useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"
import { cn } from "cn"
import { api } from "../../../convex/_generated/api"
import { LOW_AT_MAX, lowAtProblem } from "../../../convex/lib/stockPage"
import { LoadingState } from "@/components/states/states"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { saleHref } from "../sales-records/table-spec"
import { useHistoryNow } from "../sales-records/use-history-now"
import { useErrorMessage } from "@/lib/use-error-message"
import { AddStockDialog } from "./add-stock-dialog"
import { AdjustStockDialog } from "./adjust-stock-dialog"
import type { StockRow } from "./stock-columns"

/**
 * Under an opened row: bought in / sold, where to change the count (Add
 * stock, Adjust stock, Running low at; only with `ownStock.manage`) and the
 * product's history inside the plan's window.
 */
export function StockRowDetail({ row, canManage, canSeeSales }: { row: StockRow; canManage: boolean; canSeeSales: boolean }) {
  const t = useTranslations("Stock")
  const [adding, setAdding] = useState(false)
  const [adjusting, setAdjusting] = useState(false)
  return (
    <div className="flex flex-col gap-5 text-sm">
      <p className="text-muted-foreground">
        {row.leftOf === null ? (
          t("detail.noCount")
        ) : (
          t.rich("detail.summary", { bought: row.leftOf, sold: row.sold, b: (chunks) => <strong className="font-semibold text-foreground">{chunks}</strong> })
        )}
      </p>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="flex flex-col gap-5">
          {canManage ? (
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={() => setAdding(true)}>
                <PlusIcon />
                {t("add.title")}
              </Button>
              <Button type="button" variant="outline" onClick={() => setAdjusting(true)}>
                <SlidersHorizontalIcon />
                {t("adjust.button")}
              </Button>
            </div>
          ) : null}
          <LowAtField row={row} canManage={canManage} />
        </div>
        <History row={row} canSeeSales={canSeeSales} />
      </div>
      <AddStockDialog open={adding} onOpenChange={setAdding} rows={[row]} productId={row._id} />
      <AdjustStockDialog row={row} open={adjusting} onOpenChange={setAdjusting} />
    </div>
  )
}

/** "Running low at": the level for this product on the Stock page (default 3). */
function LowAtField({ row, canManage }: { row: StockRow; canManage: boolean }) {
  const t = useTranslations("Stock.lowAt")
  const setLowAt = useMutation(api.stock.setLowAt)
  const errorMessage = useErrorMessage()
  const [value, setValue] = useState(String(row.lowAt))
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const number = value.trim() === "" ? Number.NaN : Number(value)
  const unchanged = number === row.lowAt

  async function save(event: React.FormEvent) {
    event.preventDefault()
    if (lowAtProblem(number) !== null) {
      setError(t("invalid", { max: LOW_AT_MAX }))
      return
    }
    setBusy(true)
    try {
      await setLowAt({ productId: row._id, lowAt: number })
      setError(undefined)
      toast.success(t("saved"))
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-2" noValidate>
      <Label htmlFor={`low-at-${row._id}`}>{t("label")}</Label>
      <div className="flex gap-2">
        <Input
          id={`low-at-${row._id}`}
          type="number"
          inputMode="numeric"
          min={0}
          max={LOW_AT_MAX}
          step={1}
          className="w-28"
          value={value}
          readOnly={!canManage}
          aria-invalid={error ? true : undefined}
          onChange={(e) => setValue(e.target.value)}
        />
        {canManage ? (
          <Button type="submit" variant="outline" disabled={busy || unchanged}>
            {t("save")}
          </Button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">{t("help")}</p>
      )}
    </form>
  )
}

/** The product's stock moves, newest first: what, the change and the balance. */
function History({ row, canSeeSales }: { row: StockRow; canSeeSales: boolean }) {
  const t = useTranslations("Stock.history")
  const format = useFormatter()
  const now = useHistoryNow()
  const history = useQuery(api.stock.history, { productId: row._id, now })
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-semibold">{t("title")}</h3>
      {history === undefined ? (
        <LoadingState />
      ) : history.rows.length === 0 ? (
        <p className="text-muted-foreground">{t("empty")}</p>
      ) : (
        <ul className="flex flex-col divide-y rounded-lg border bg-card">
          {history.rows.map((e) => (
            <li key={e._id} className="flex items-start justify-between gap-3 px-3 py-2">
              <span className="flex min-w-0 flex-col">
                <span className="font-medium">
                  {t(`kinds.${e.kind as "sold"}`)}
                  {e.sale && canSeeSales ? (
                    <>
                      {" "}
                      <Link href={saleHref(e.sale)} className="text-xs font-normal underline underline-offset-2 focus-ring">
                        {t("viewSale")}
                      </Link>
                    </>
                  ) : null}
                </span>
                <span className="text-xs text-muted-foreground">
                  {format.dateTime(e.at, { dateStyle: "medium", timeStyle: "short", timeZone: history.timeZone })}
                  {e.note ? ` · ${e.note}` : ""}
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end tabular-nums">
                <span className={cn("font-semibold", e.change < 0 ? "text-destructive" : "text-tag-success-foreground")}>
                  {e.change > 0 ? `+${e.change}` : e.change}
                </span>
                <span className="text-xs text-muted-foreground">{t("balance", { count: e.balance })}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {history?.historyMonths != null ? <p className="text-xs text-muted-foreground">{t("window", { count: history.historyMonths })}</p> : null}
    </section>
  )
}
