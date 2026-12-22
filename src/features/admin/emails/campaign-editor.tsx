"use client"

import { useMutation, useQuery } from "convex/react"
import { useTranslations } from "next-intl"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import { PageTitle } from "@/components/shell/page-title"
import { EmptyState, LoadingState } from "@/components/states/states"
import { Button } from "@/components/ui/button"
import { useErrorMessage } from "@/lib/use-error-message"
import { AudienceStep } from "./audience-step"
import { EMPTY_DRAFT, fromAudience, problemOf, toAudience, type Draft } from "./draft"
import { MessageStep } from "./message-step"
import { PreviewStep } from "./preview-step"
import { SendStep } from "./send-step"

const STEPS = ["audience", "message", "preview", "send"] as const
type Step = (typeof STEPS)[number]

/** /admin/emails/new and /admin/emails/<id>: the four-step campaign editor. Only drafts can be edited. */
export function CampaignEditor({ campaignId }: { campaignId?: string }) {
  const existing = useQuery(api.admin.campaigns.get, campaignId ? { campaignId } : "skip")
  const t = useTranslations("AdminEmails")
  if (campaignId && existing === undefined) return <LoadingState />
  if (campaignId && (existing === null || existing === undefined)) {
    return <EmptyState title={t("notFoundTitle")} body={t("notFoundBody")} />
  }
  return <Editor existing={existing ?? null} />
}

type Existing = NonNullable<ReturnType<typeof useQuery<typeof api.admin.campaigns.get>>>

function Editor({ existing }: { existing: Existing | null }) {
  const t = useTranslations("AdminEmails")
  const router = useRouter()
  const errorMessage = useErrorMessage()
  const save = useMutation(api.admin.campaigns.save)
  const [step, setStep] = useState<Step>("audience")
  const [draft, setDraft] = useState<Draft>(() =>
    existing
      ? {
          type: existing.type,
          audience: fromAudience(existing.audience, new Map(existing.audienceUsers.map((u) => [u._id, u.email]))),
          content: existing.content,
        }
      : EMPTY_DRAFT,
  )
  const [urls, setUrls] = useState<Record<string, string>>(() =>
    Object.fromEntries((existing?.images ?? []).flatMap((i) => (i.url ? [[i.storageId, i.url]] : []))),
  )
  const saved = useRef<{ id: Id<"emailCampaigns"> | null; version: number }>({ id: existing?._id ?? null, version: existing?.version ?? 0 })
  const [saving, setSaving] = useState(false)
  const [showProblems, setShowProblems] = useState(false)

  // A campaign that already started can't be edited: back to the list with its drawer open.
  useEffect(() => {
    if (existing && existing.status !== "draft") router.replace(`/admin/emails?open=${existing._id}`)
  }, [existing, router])

  const audience = toAudience(draft.audience)
  const contentProblem = problemOf(draft.content)

  async function persist(quiet = false): Promise<{ campaignId: Id<"emailCampaigns">; version: number } | null> {
    if (!audience || contentProblem) {
      setShowProblems(true)
      toast.error(t("fixFirst"))
      return null
    }
    setSaving(true)
    try {
      const result = await save({
        campaignId: saved.current.id ?? undefined,
        expectedVersion: saved.current.id ? saved.current.version : undefined,
        type: draft.type,
        audience,
        content: draft.content,
      })
      saved.current = { id: result.campaignId, version: result.version }
      if (!quiet) toast.success(t("saved"))
      return result
    } catch (error) {
      toast.error(errorMessage(error))
      return null
    } finally {
      setSaving(false)
    }
  }

  function go(next: Step) {
    if (STEPS.indexOf(next) > 1 && contentProblem) {
      setShowProblems(true)
      setStep("message")
      return
    }
    if (STEPS.indexOf(next) > 0 && !audience) {
      setStep("audience")
      return
    }
    setStep(next)
  }

  const index = STEPS.indexOf(step)
  return (
    <div className="flex flex-col gap-4">
      <PageTitle title={existing ? t("editTitle") : t("newTitle")} />
      <ol className="flex flex-wrap gap-2" aria-label={t("steps")}>
        {STEPS.map((s, i) => (
          <li key={s}>
            <Button type="button" size="sm" variant={s === step ? "default" : "outline"} aria-current={s === step ? "step" : undefined} onClick={() => go(s)}>
              {i + 1}. {t(`steps_${s}`)}
            </Button>
          </li>
        ))}
      </ol>

      {step === "audience" ? <AudienceStep draft={draft} onChange={setDraft} /> : null}
      {step === "message" ? (
        <MessageStep
          content={draft.content}
          onChange={(content) => setDraft({ ...draft, content })}
          urls={urls}
          onUrl={(id, url) => setUrls((u) => ({ ...u, [id]: url }))}
          showProblems={showProblems}
        />
      ) : null}
      {step === "preview" ? <PreviewStep content={draft.content} type={draft.type} /> : null}
      {step === "send" ? (
        <SendStep draft={draft} ensureSaved={() => persist(true)} onDone={() => router.push("/admin/emails")} />
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
        <Button type="button" variant="ghost" disabled={index === 0} onClick={() => go(STEPS[index - 1])}>
          {t("back")}
        </Button>
        <div className="flex gap-2">
          <Button type="button" variant="outline" disabled={saving} onClick={() => void persist()}>
            {t("saveDraft")}
          </Button>
          {index < STEPS.length - 1 ? (
            <Button type="button" onClick={() => go(STEPS[index + 1])}>
              {t("next")}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  )
}
