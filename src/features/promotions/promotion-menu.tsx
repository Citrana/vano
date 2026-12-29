"use client"

import { useMutation } from "convex/react"
import { CopyIcon, MoreVerticalIcon, PauseIcon, PencilIcon, PlayIcon, ReceiptTextIcon, Trash2Icon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"
import { api } from "../../../convex/_generated/api"
import type { Id } from "../../../convex/_generated/dataModel"
import type { SaleStatus } from "../../../convex/lib/sales/active"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { RecordBundleDialog } from "@/features/bundles/record-bundle-dialog"
import { useErrorMessage } from "@/lib/use-error-message"

export type PromotionRef = {
  kind: "offer" | "bundle"
  id: string
  name: string
  status: SaleStatus
  /** Paused by the seller or by an admin. */
  paused: boolean
  /** The plan has no offers: only pause and delete are offered. */
  locked: boolean
}

/**
 * The ⋯ actions of an offer or a bundle (edit, duplicate, pause / resume, delete,
 * record a bundle sale), used by the list rows and the details panel so both
 * behave the same. Mutations and plan rules are the existing ones.
 */
export function PromotionMenu({ item, onDeleted }: { item: PromotionRef; onDeleted?: () => void }) {
  const ts = useTranslations("Sales")
  const tb = useTranslations("Bundles")
  const tc = useTranslations("Common")
  const errorMessage = useErrorMessage()
  const router = useRouter()
  const pauseSale = useMutation(api.sales.pause)
  const resumeSale = useMutation(api.sales.resume)
  const duplicateSale = useMutation(api.sales.duplicate)
  const removeSale = useMutation(api.sales.remove)
  const pauseBundle = useMutation(api.bundles.pause)
  const resumeBundle = useMutation(api.bundles.resume)
  const removeBundle = useMutation(api.bundles.remove)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [recording, setRecording] = useState(false)
  const [pending, setPending] = useState(false)

  const offer = item.kind === "offer"
  const words = offer
    ? {
        actions: ts("actions", { name: item.name }),
        paused: ts("pausedToast"),
        resumed: ts("resumedToast"),
        deleted: ts("deleted"),
        deleteTitle: ts("deleteTitle"),
        deleteBody: ts("deleteBody", { name: item.name }),
        pause: ts("pause"),
        resume: ts("resume"),
      }
    : {
        actions: tb("actions", { name: item.name }),
        paused: tb("pausedToast"),
        resumed: tb("resumedToast"),
        deleted: tb("deleted"),
        deleteTitle: tb("deleteTitle"),
        deleteBody: tb("deleteBody", { name: item.name }),
        pause: tb("pause"),
        resume: tb("resume"),
      }
  const editHref = offer ? `/dashboard/promotions/offers/${item.id}` : `/dashboard/promotions/bundles/${item.id}`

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

  const saleId = item.id as Id<"sales">
  const bundleId = item.id as Id<"bundles">

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-11 shrink-0" aria-label={words.actions} disabled={pending} />}>
          <MoreVerticalIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent className="min-w-48">
          {!offer && item.status === "running" ? (
            <DropdownMenuItem className="min-h-11" onClick={() => setRecording(true)}>
              <ReceiptTextIcon /> {tb("recordSale")}
            </DropdownMenuItem>
          ) : null}
          {!item.locked ? (
            <DropdownMenuItem className="min-h-11" onClick={() => router.push(editHref)}>
              <PencilIcon /> {tc("edit")}
            </DropdownMenuItem>
          ) : null}
          {offer && !item.locked ? (
            <DropdownMenuItem
              className="min-h-11"
              onClick={async () => {
                setPending(true)
                try {
                  const id = await duplicateSale({ saleId, name: ts("copyName", { name: item.name }).slice(0, 60) })
                  toast.success(ts("duplicated"))
                  router.push(`/dashboard/promotions/offers/${id}`)
                } catch (error) {
                  toast.error(errorMessage(error))
                } finally {
                  setPending(false)
                }
              }}
            >
              <CopyIcon /> {ts("duplicate")}
            </DropdownMenuItem>
          ) : null}
          {item.status !== "ended" && !item.paused ? (
            <DropdownMenuItem
              className="min-h-11"
              onClick={() => run(() => (offer ? pauseSale({ saleId }) : pauseBundle({ bundleId })), words.paused)}
            >
              <PauseIcon /> {words.pause}
            </DropdownMenuItem>
          ) : null}
          {item.status !== "ended" && item.paused && !item.locked ? (
            <DropdownMenuItem
              className="min-h-11"
              onClick={() => run(() => (offer ? resumeSale({ saleId }) : resumeBundle({ bundleId })), words.resumed)}
            >
              <PlayIcon /> {words.resume}
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem className="min-h-11 text-destructive" onClick={() => setConfirmDelete(true)}>
            <Trash2Icon /> {tc("delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent>
          <DialogTitle>{words.deleteTitle}</DialogTitle>
          <DialogDescription>{words.deleteBody}</DialogDescription>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>{tc("cancel")}</DialogClose>
            <Button
              className="bg-destructive text-white hover:bg-destructive/90"
              disabled={pending}
              onClick={async () => {
                if (await run(() => (offer ? removeSale({ saleId }) : removeBundle({ bundleId })), words.deleted)) {
                  setConfirmDelete(false)
                  onDeleted?.()
                }
              }}
            >
              {pending ? tc("deleting") : tc("delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {recording ? <RecordBundleDialog bundleId={item.id} onClose={() => setRecording(false)} /> : null}
    </>
  )
}
