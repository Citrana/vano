"use client"

import { useMutation, usePaginatedQuery, useQuery } from "convex/react"
import { MailXIcon } from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"
import { api } from "../../../../convex/_generated/api"
import { EmptyState, LoadingState } from "@/components/states/states"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardTitle } from "@/components/ui/card"
import { NativeSelect } from "@/components/ui/native-select"
import { DetailItem, DetailList } from "@/components/data-table/detail-list"
import { StatusTag } from "@/components/data-table/status-tag"
import { useErrorMessage } from "@/lib/use-error-message"
import { cn } from "cn"
import { useAdminViewer } from "../shell/use-admin-viewer"
import type { RecipientStatus } from "../../../../convex/lib/campaigns/types"

/** The campaign drawer: delivery counts, the recipients with their status, and the actions the viewer may take. */
export function CampaignDetails({ campaignId }: { campaignId: string }) {
  const t = useTranslations("AdminEmails")
  const format = useFormatter()
  const router = useRouter()
  const { viewer } = useAdminViewer()
  const campaign = useQuery(api.admin.campaigns.get, { campaignId })
  const cancel = useMutation(api.admin.campaigns.cancel)
  const duplicate = useMutation(api.admin.campaigns.duplicate)
  const errorMessage = useErrorMessage()
  const [busy, setBusy] = useState(false)

  if (campaign === undefined || !viewer) return <LoadingState />
  if (campaign === null) return <EmptyState icon={<MailXIcon />} title={t("notFoundTitle")} body={t("notFoundBody")} />

  const canSend = viewer.permissions.includes("emails.send")
  const run = async (action: () => Promise<unknown>, done?: string) => {
    setBusy(true)
    try {
      await action()
      if (done) toast.success(done)
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }
  const c = campaign.counts

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="flex flex-col gap-1">
          <CardTitle className="break-words">{campaign.content.en.subject}</CardTitle>
          <StatusTag kind="campaign" status={campaign.status} />
        </div>
        <DetailList>
          <DetailItem label={t("typeLabel")}>{t(`types.${campaign.type}`)}</DetailItem>
          <DetailItem label={t("audienceLabel")}>{t(`audienceKinds.${campaign.audience.kind}`)}</DetailItem>
          <DetailItem label={t("createdBy")}>{campaign.createdBy}</DetailItem>
          {campaign.scheduledFor ? <DetailItem label={t("scheduledAt")}>{format.dateTime(new Date(campaign.scheduledFor), { dateStyle: "long", timeStyle: "short" })}</DetailItem> : null}
          {campaign.startedAt ? <DetailItem label={t("startedAt")}>{format.dateTime(new Date(campaign.startedAt), { dateStyle: "long", timeStyle: "short" })}</DetailItem> : null}
          {campaign.finishedAt ? <DetailItem label={t("finishedAt")}>{format.dateTime(new Date(campaign.finishedAt), { dateStyle: "long", timeStyle: "short" })}</DetailItem> : null}
        </DetailList>
        {campaign.status !== "draft" ? (
          <DetailList>
            <DetailItem label={t("counts.sent")}>{c.sent}</DetailItem>
            <DetailItem label={t("counts.queued")}>{c.queued}</DetailItem>
            <DetailItem label={t("counts.failed")}>{c.failed}</DetailItem>
            <DetailItem label={t("counts.skipped")}>{c.skipped}</DetailItem>
            {c.cancelled > 0 ? <DetailItem label={t("counts.cancelled")}>{c.cancelled}</DetailItem> : null}
          </DetailList>
        ) : null}
        {campaign.status !== "draft" ? <p className="text-xs text-muted-foreground">{t("deliveryNote")}</p> : null}
      </Card>

      {canSend ? (
        <Card>
          <CardTitle>{t("actions")}</CardTitle>
          <div className="flex flex-wrap gap-2">
            {campaign.status === "draft" ? (
              <Link href={`/admin/emails/${campaign._id}`} className={cn(buttonVariants())}>
                {t("openEditor")}
              </Link>
            ) : null}
            {campaign.status === "scheduled" || campaign.status === "sending" ? (
              <Button type="button" variant="outline" disabled={busy} onClick={() => run(() => cancel({ campaignId: campaign._id }), t("cancelled"))}>
                {campaign.status === "scheduled" ? t("unschedule") : t("stop")}
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => run(async () => router.push(`/admin/emails/${await duplicate({ campaignId: campaign._id })}`))}
            >
              {t("duplicate")}
            </Button>
          </div>
        </Card>
      ) : null}

      {campaign.status !== "draft" && campaign.status !== "scheduled" ? <Recipients campaignId={campaign._id} /> : null}
    </div>
  )
}

function Recipients({ campaignId }: { campaignId: ReturnType<typeof useQuery<typeof api.admin.campaigns.get>> extends infer T ? (T extends { _id: infer I } ? I : never) : never }) {
  const t = useTranslations("AdminEmails")
  const [status, setStatus] = useState<RecipientStatus | "">("")
  const { results, status: loading, loadMore } = usePaginatedQuery(
    api.admin.campaigns.recipients,
    { campaignId, status: status || undefined },
    { initialNumItems: 25 },
  )
  return (
    <Card>
      <CardTitle>{t("recipients")}</CardTitle>
      <NativeSelect aria-label={t("recipientStatus")} value={status} onChange={(e) => setStatus(e.target.value as RecipientStatus | "")}>
        <option value="">{t("allRecipients")}</option>
        {(["queued", "sent", "failed", "skipped", "cancelled"] as const).map((s) => (
          <option key={s} value={s}>
            {t(`counts.${s}`)}
          </option>
        ))}
      </NativeSelect>
      <ul className="flex flex-col divide-y">
        {results.map((r) => (
          <li key={r._id} className="flex flex-col gap-0.5 py-2 text-sm">
            <span className="break-all">{r.email}</span>
            <span className="text-xs text-muted-foreground">
              {t(`counts.${r.status}`)}
              {r.reason ? ` · ${t(`skipReasons.${r.reason}`)}` : ""}
              {r.error ? ` · ${r.error}` : ""}
            </span>
          </li>
        ))}
      </ul>
      {loading === "LoadingFirstPage" ? <LoadingState /> : null}
      {loading === "CanLoadMore" ? (
        <Button type="button" variant="outline" onClick={() => loadMore(25)}>
          {t("loadMore")}
        </Button>
      ) : null}
    </Card>
  )
}
