"use client"

import { useMutation } from "convex/react"
import { ClockIcon, InfoIcon, Undo2Icon, XCircleIcon } from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
import { useState, type ReactNode } from "react"
import { toast } from "sonner"
import { api } from "../../../../convex/_generated/api"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog"
import type { MineLook } from "@/features/shop-looks/editor/use-look-editor"
import { useErrorMessage } from "@/lib/use-error-message"

function Banner({ icon, children, action }: { icon: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <div role="status" className="flex flex-wrap items-center gap-3 rounded-lg border bg-card p-3 text-sm">
      {icon}
      <div className="flex min-w-0 flex-1 basis-52 flex-col gap-1">{children}</div>
      {action}
    </div>
  )
}

/**
 * Where a template switch stands (CLAUDE.md "Shop templates"): waiting for
 * review (cancel), refused (with the reason), or approved and still
 * reversible. Only `canManage` (owner and Managers) gets the buttons.
 */
export function TemplateRequestBanner({ state, canManage, suspended }: { state: MineLook["templateSwitch"]; canManage: boolean; suspended: boolean }) {
  const t = useTranslations("TemplateRequests")
  const names = useTranslations("ShopTemplates.names")
  const tc = useTranslations("Common")
  const format = useFormatter()
  const errorMessage = useErrorMessage()
  const cancel = useMutation(api.templateRequests.cancel)
  const revert = useMutation(api.templateRequests.revert)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const { pending, rejected, revert: undo } = state
  if (!pending && !rejected && !undo) return null
  const date = (ms: number) => format.dateTime(new Date(ms), { dateStyle: "medium" })
  const disabled = busy || suspended

  async function run(action: () => Promise<unknown>, done: string) {
    setBusy(true)
    try {
      await action()
      toast.success(done)
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setBusy(false)
      setConfirm(false)
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {pending ? (
        <Banner
          icon={<ClockIcon className="size-4 shrink-0" aria-hidden />}
          action={
            canManage ? (
              <Button type="button" variant="outline" disabled={disabled} onClick={() => void run(() => cancel({ requestId: pending.requestId }), t("cancelled"))}>
                {t("cancel")}
              </Button>
            ) : null
          }
        >
          <p className="font-semibold">{t("pendingTitle")}</p>
          <p className="text-muted-foreground">{t("pendingBody", { name: names(pending.template), date: date(pending.requestedAt) })}</p>
        </Banner>
      ) : null}
      {rejected ? (
        <Banner icon={<XCircleIcon className="size-4 shrink-0 text-destructive" aria-hidden />}>
          <p className="font-semibold">{t("rejectedTitle", { name: names(rejected.template) })}</p>
          <p className="break-words text-muted-foreground">{t("rejectedReason", { reason: rejected.reason })}</p>
        </Banner>
      ) : null}
      {undo ? (
        <Banner
          icon={<InfoIcon className="size-4 shrink-0" aria-hidden />}
          action={
            canManage ? (
              <Button type="button" variant="outline" disabled={disabled} onClick={() => setConfirm(true)}>
                <Undo2Icon />
                {t("revert", { name: names(undo.template) })}
              </Button>
            ) : null
          }
        >
          <p>{t("revertBody", { name: names(undo.template), date: date(undo.until) })}</p>
        </Banner>
      ) : null}

      {undo ? (
        <Dialog open={confirm} onOpenChange={setConfirm}>
          <DialogContent>
            <DialogTitle>{t("revertTitle", { name: names(undo.template) })}</DialogTitle>
            <DialogDescription>{t("revertConfirm")}</DialogDescription>
            <DialogFooter>
              <DialogClose render={<Button variant="outline" />}>{tc("cancel")}</DialogClose>
              <Button disabled={disabled} onClick={() => void run(() => revert({ requestId: undo.requestId }), t("reverted"))}>
                {t("revert", { name: names(undo.template) })}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  )
}
