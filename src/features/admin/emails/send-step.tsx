"use client"

import { useMutation, useQuery } from "convex/react"
import { useFormatter, useTranslations } from "next-intl"
import { useState } from "react"
import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import { scheduleProblem } from "../../../../convex/lib/campaigns/rules"
import { Button } from "@/components/ui/button"
import { Card, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useErrorMessage } from "@/lib/use-error-message"
import { toAudience, type Draft } from "./draft"
import { AudienceCount } from "./audience-step"

/** Step 4: send now (after a confirmation with the exact count) or schedule. */
export function SendStep({
  draft,
  onDone,
  ensureSaved,
}: {
  draft: Draft
  /** Saves the draft first; returns the id and version to send. */
  ensureSaved: () => Promise<{ campaignId: Id<"emailCampaigns">; version: number } | null>
  onDone: () => void
}) {
  const t = useTranslations("AdminEmails.send")
  const format = useFormatter()
  const status = useQuery(api.admin.campaigns.status, {})
  const audience = toAudience(draft.audience)
  const preview = useQuery(api.admin.campaigns.audiencePreview, audience ? { audience, type: draft.type } : "skip")
  const send = useMutation(api.admin.campaigns.send)
  const schedule = useMutation(api.admin.campaigns.schedule)
  const errorMessage = useErrorMessage()
  const [confirm, setConfirm] = useState(false)
  const [when, setWhen] = useState("")
  // Read once per edit of the date, not on every render.
  const [now, setNow] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const at = when === "" ? null : new Date(when).getTime()
  const scheduleInvalid = at === null || Number.isNaN(at) || scheduleProblem(at, now)
  const optOutBlocked = draft.type !== "notice" && status !== undefined && !status.canSendOptOut
  const count = preview?.count ?? 0

  async function run(action: (id: Id<"emailCampaigns">, v: number) => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      const saved = await ensureSaved()
      if (!saved) return
      await action(saved.campaignId, saved.version)
      setConfirm(false)
      onDone()
    } catch (e) {
      setError(errorMessage(e))
      setConfirm(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardTitle>{t("summary")}</CardTitle>
        <AudienceCount draft={draft} />
        {status ? (
          <p className="text-xs text-muted-foreground">
            {t("limits", { limit: status.dailyLimit, margin: status.margin, left: status.budgetToday })}
          </p>
        ) : null}
        {status?.provider === "log" ? <p className="text-xs text-muted-foreground">{t("logMode")}</p> : null}
        {optOutBlocked ? <p role="alert" className="text-sm text-destructive">{t("needsUnsubscribe")}</p> : null}
        {draft.type === "notice" ? <p className="text-xs text-muted-foreground">{t("noticeNote")}</p> : null}
      </Card>

      <Card>
        <CardTitle>{t("now")}</CardTitle>
        <Button type="button" className="self-start" disabled={busy || count === 0 || optOutBlocked || preview === undefined} onClick={() => setConfirm(true)}>
          {t("sendNow")}
        </Button>
      </Card>

      <Card>
        <CardTitle>{t("later")}</CardTitle>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="when">{t("when")}</Label>
          <Input id="when" type="datetime-local" value={when} onChange={(e) => {
              setWhen(e.target.value)
              setNow(Date.now())
            }} className="max-w-xs" />
          <p className="text-xs text-muted-foreground">{t("whenHelp", { zone: Intl.DateTimeFormat().resolvedOptions().timeZone })}</p>
          {when !== "" && scheduleInvalid ? <p role="alert" className="text-xs text-destructive">{t("whenInvalid")}</p> : null}
        </div>
        <Button
          type="button"
          variant="outline"
          className="self-start"
          disabled={busy || scheduleInvalid || count === 0 || optOutBlocked}
          onClick={() => run((id, v) => schedule({ campaignId: id, expectedVersion: v, at: at! }))}
        >
          {t("schedule")}
        </Button>
        {at !== null && !scheduleInvalid ? <p className="text-xs text-muted-foreground">{t("scheduledFor", { date: format.dateTime(new Date(at), { dateStyle: "long", timeStyle: "short" }) })}</p> : null}
      </Card>

      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}

      <Dialog open={confirm} onOpenChange={(open) => !busy && setConfirm(open)}>
        <DialogContent>
          <DialogTitle>{t("confirmTitle", { count })}</DialogTitle>
          <DialogDescription>{t("confirmBody")}</DialogDescription>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={() => setConfirm(false)}>
              {t("back")}
            </Button>
            <Button type="button" disabled={busy} onClick={() => run((id, v) => send({ campaignId: id, expectedVersion: v, expectedRecipients: count }))}>
              {t("confirm", { count })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
