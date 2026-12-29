"use client"

import { useMutation, useQuery } from "convex/react"
import { LayersIcon, MoreVerticalIcon, PauseIcon, PencilIcon, PlayIcon, PlusIcon, ReceiptTextIcon, Trash2Icon } from "lucide-react"
import { useFormatter, useLocale, useTranslations } from "next-intl"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"
import { api } from "../../../convex/_generated/api"
import type { Id } from "../../../convex/_generated/dataModel"
import { BUNDLES_MAX, bundleStatusAt } from "../../../convex/lib/bundles/rules"
import { formatMoney } from "../../../convex/lib/money"
import { StatusTag } from "@/components/data-table/status-tag"
import { EmptyState, LoadingState } from "@/components/states/states"
import { Button, buttonVariants } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { useNow } from "@/features/shop-looks/editor/schedule-fields"
import { useErrorMessage } from "@/lib/use-error-message"
import { RecordBundleDialog } from "./record-bundle-dialog"

/**
 * Bundles on the Offers page (CLAUDE.md "Bundles"): the list with status,
 * terms, products in the group and a warning when nobody saves; an empty
 * state; the "Available on Pro" card without the plan feature (saved
 * bundles stay listed and can be paused or deleted).
 */
export function BundlesSection() {
  const t = useTranslations("Bundles")
  const tc = useTranslations("Common")
  const locale = useLocale()
  const format = useFormatter()
  const data = useQuery(api.bundles.listMine, {})
  const now = useNow()
  const router = useRouter()
  const errorMessage = useErrorMessage()
  const pause = useMutation(api.bundles.pause)
  const resume = useMutation(api.bundles.resume)
  const remove = useMutation(api.bundles.remove)
  const [deleting, setDeleting] = useState<{ id: Id<"bundles">; name: string } | null>(null)
  const [recording, setRecording] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  if (data === undefined) return <LoadingState />
  const locked = !data.entitled
  const full = data.bundles.length >= BUNDLES_MAX

  async function run(action: () => Promise<unknown>, done: string) {
    setPending(true)
    try {
      await action()
      toast.success(done)
      return true
    } catch (error) {
      toast.error(errorMessage(error))
      return false
    } finally {
      setPending(false)
    }
  }

  return (
    <section aria-labelledby="bundles-title" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 id="bundles-title" className="text-lg font-bold">
            {t("title")}
          </h2>
          <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        {!locked && !full ? (
          <Link href="/dashboard/promotions/offers/bundles/new" className={buttonVariants({ variant: "outline" })}>
            <PlusIcon /> {t("new")}
          </Link>
        ) : null}
      </div>
      {data.bundles.length === 0 ? (
        // On Free the Offers page already shows the upgrade note above.
        locked ? null : (
          <EmptyState
            icon={<LayersIcon />}
            title={t("emptyTitle")}
            body={t("emptyBody")}
            action={
              <Link href="/dashboard/promotions/offers/bundles/new" className={buttonVariants()}>
                <PlusIcon /> {t("new")}
              </Link>
            }
          />
        )
      ) : (
        <ul className="flex flex-col divide-y rounded-xl border bg-card">
          {data.bundles.map((b) => {
            const status = bundleStatusAt(b, now)
            const paused = b.paused || b.adminPause !== null
            return (
              <li key={b._id} className="flex flex-col gap-1 py-1.5 ps-4 pe-1">
                <div className="flex items-center gap-3">
                  <div className="grid min-w-0 flex-1 gap-x-4 gap-y-0.5 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1.4fr)] md:items-center">
                    <div className="flex min-w-0 items-center gap-2">
                      <h3 className="min-w-0 truncate text-sm font-semibold">{b.name}</h3>
                      <StatusTag kind="sale" status={status} />
                    </div>
                    <p className="truncate text-sm tabular-nums">
                      {t("terms", { count: b.quantity, price: formatMoney(b.price, data.currency, locale) })} · {t("productCount", { count: b.products })}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {b.endsAt === null
                        ? t("noEnd")
                        : t("until", { end: format.dateTime(new Date(b.endsAt), { dateStyle: "medium", timeStyle: "short" }) })}
                    </p>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={<Button variant="ghost" size="icon" className="size-11 shrink-0" aria-label={t("actions", { name: b.name })} disabled={pending} />}
                    >
                      <MoreVerticalIcon />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="min-w-48">
                      {status === "running" ? (
                        <DropdownMenuItem className="min-h-11" onClick={() => setRecording(b._id)}>
                          <ReceiptTextIcon /> {t("recordSale")}
                        </DropdownMenuItem>
                      ) : null}
                      {!locked ? (
                        <DropdownMenuItem className="min-h-11" onClick={() => router.push(`/dashboard/promotions/offers/bundles/${b._id}`)}>
                          <PencilIcon /> {tc("edit")}
                        </DropdownMenuItem>
                      ) : null}
                      {status !== "ended" && !paused ? (
                        <DropdownMenuItem className="min-h-11" onClick={() => run(() => pause({ bundleId: b._id }), t("pausedToast"))}>
                          <PauseIcon /> {t("pause")}
                        </DropdownMenuItem>
                      ) : null}
                      {status !== "ended" && paused && !locked ? (
                        <DropdownMenuItem className="min-h-11" onClick={() => run(() => resume({ bundleId: b._id }), t("resumedToast"))}>
                          <PlayIcon /> {t("resume")}
                        </DropdownMenuItem>
                      ) : null}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem className="min-h-11 text-destructive" onClick={() => setDeleting({ id: b._id, name: b.name })}>
                        <Trash2Icon /> {tc("delete")}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                {b.adminPause ? (
                  <p role="note" className="pe-3 pb-1 text-xs text-destructive">
                    {t("adminPaused", { reason: b.adminPause.reason })}
                  </p>
                ) : null}
                {b.warning && status !== "ended" ? <p className="pe-3 pb-1 text-xs text-tag-warning-foreground">{t("notLower", { count: b.quantity })}</p> : null}
                {b.products < b.quantity && status !== "ended" ? (
                  <p className="pe-3 pb-1 text-xs text-tag-warning-foreground">{t("notEnough", { count: b.quantity })}</p>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}

      <Dialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent>
          <DialogTitle>{t("deleteTitle")}</DialogTitle>
          <DialogDescription>{deleting ? t("deleteBody", { name: deleting.name }) : null}</DialogDescription>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>{tc("cancel")}</DialogClose>
            <Button
              className="bg-destructive text-white hover:bg-destructive/90"
              disabled={pending}
              onClick={async () => {
                if (deleting && (await run(() => remove({ bundleId: deleting.id }), t("deleted")))) setDeleting(null)
              }}
            >
              {pending ? tc("deleting") : tc("delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {recording ? <RecordBundleDialog bundleId={recording} onClose={() => setRecording(null)} /> : null}
    </section>
  )
}
