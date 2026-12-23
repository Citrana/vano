"use client"

import { useMutation } from "convex/react"
import { ArrowDownIcon, ArrowUpIcon, ImagePlusIcon, Loader2Icon, PlusIcon, TrashIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useRef, useState } from "react"
import { toast } from "sonner"
import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import {
  ALT_MAX,
  BLOCKS_MAX,
  LABEL_MAX,
  TEXT_BLOCK_MAX,
  blockProblem,
} from "../../../../convex/lib/campaigns/rules"
import type { CampaignBlock } from "../../../../convex/lib/campaigns/types"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { useErrorMessage } from "@/lib/use-error-message"
import { useImageUpload } from "@/lib/use-image-upload"
import { newBlock } from "./draft"

/**
 * Simple blocks for one language: text, image, button. Problems come from
 * the server's own `blockProblem`, so the form can never accept what the
 * server refuses. Image URLs are kept by storage id in `urls` (also used
 * by the preview).
 */
export function BlocksEditor({
  blocks,
  onChange,
  urls,
  onUrl,
  showProblems,
}: {
  blocks: CampaignBlock[]
  onChange: (blocks: CampaignBlock[]) => void
  urls: Record<string, string>
  onUrl: (id: Id<"_storage">, url: string) => void
  showProblems: boolean
}) {
  const t = useTranslations("AdminEmails.blocks")
  const patch = (i: number, next: CampaignBlock) => onChange(blocks.map((b, j) => (j === i ? next : b)))
  const move = (i: number, by: -1 | 1) => {
    const next = [...blocks]
    ;[next[i], next[i + by]] = [next[i + by], next[i]]
    onChange(next)
  }
  const full = blocks.length >= BLOCKS_MAX

  return (
    <div className="flex flex-col gap-3">
      {blocks.map((block, i) => {
        const problem = showProblems ? blockProblem(block) : null
        return (
          <Card key={i} className="gap-3 p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium">{t(block.type)}</p>
              <div className="flex gap-1">
                <Button type="button" variant="ghost" size="icon" disabled={i === 0} aria-label={t("up")} onClick={() => move(i, -1)}>
                  <ArrowUpIcon />
                </Button>
                <Button type="button" variant="ghost" size="icon" disabled={i === blocks.length - 1} aria-label={t("down")} onClick={() => move(i, 1)}>
                  <ArrowDownIcon />
                </Button>
                <Button type="button" variant="ghost" size="icon" aria-label={t("remove")} onClick={() => onChange(blocks.filter((_, j) => j !== i))}>
                  <TrashIcon />
                </Button>
              </div>
            </div>
            {block.type === "text" ? (
              <>
                <Textarea
                  value={block.text}
                  maxLength={TEXT_BLOCK_MAX}
                  rows={5}
                  aria-label={t("text")}
                  aria-invalid={problem !== null}
                  onChange={(e) => patch(i, { ...block, text: e.target.value })}
                />
                <p className="text-xs text-muted-foreground">{t("textHelp")}</p>
              </>
            ) : null}
            {block.type === "button" ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label>{t("label")}</Label>
                  <Input value={block.label} maxLength={LABEL_MAX} aria-invalid={problem === "label"} onChange={(e) => patch(i, { ...block, label: e.target.value })} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label>{t("url")}</Label>
                  <Input type="url" inputMode="url" value={block.url} aria-invalid={problem === "url"} onChange={(e) => patch(i, { ...block, url: e.target.value })} />
                </div>
              </div>
            ) : null}
            {block.type === "image" ? (
              <div className="flex flex-col gap-3">
                {urls[block.storageId] ? (
                  // eslint-disable-next-line @next/next/no-img-element -- Convex storage URL
                  <img src={urls[block.storageId]} alt="" className="max-h-48 w-auto self-start rounded-md border" />
                ) : null}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <Label>{t("alt")}</Label>
                    <Input value={block.alt} maxLength={ALT_MAX} aria-invalid={problem === "alt"} onChange={(e) => patch(i, { ...block, alt: e.target.value })} />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label>{t("link")}</Label>
                    <Input type="url" inputMode="url" value={block.link ?? ""} placeholder="https://" aria-invalid={problem === "link"} onChange={(e) => patch(i, { ...block, link: e.target.value })} />
                  </div>
                </div>
              </div>
            ) : null}
            {problem ? <p role="alert" className="text-xs text-destructive">{t(`problem.${problem}`)}</p> : null}
          </Card>
        )
      })}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={full} onClick={() => onChange([...blocks, newBlock("text")!])}>
          <PlusIcon /> {t("addText")}
        </Button>
        <ImageButton
          disabled={full}
          onAdd={(storageId, url) => {
            onUrl(storageId, url)
            onChange([...blocks, { type: "image", storageId, alt: "" }])
          }}
        />
        <Button type="button" variant="outline" disabled={full} onClick={() => onChange([...blocks, newBlock("button")!])}>
          <PlusIcon /> {t("addButton")}
        </Button>
      </div>
      {full ? <p className="text-xs text-muted-foreground">{t("full", { max: BLOCKS_MAX })}</p> : null}
    </div>
  )
}

function ImageButton({ disabled, onAdd }: { disabled: boolean; onAdd: (id: Id<"_storage">, url: string) => void }) {
  const t = useTranslations("AdminEmails.blocks")
  const upload = useImageUpload({ source: "campaign" })
  const register = useMutation(api.admin.campaigns.registerImage)
  const errorMessage = useErrorMessage()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  async function pick(file: File | undefined) {
    if (!file) return
    setBusy(true)
    try {
      const storageId = await upload(file)
      const url = await register({ storageId })
      onAdd(storageId, url)
    } catch (error) {
      toast.error(error instanceof Error && error.message === "NOT_AN_IMAGE" ? t("notAnImage") : errorMessage(error))
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ""
    }
  }

  return (
    <>
      <input ref={input} type="file" accept="image/*" className="sr-only" aria-label={t("addImage")} onChange={(e) => pick(e.target.files?.[0])} />
      <Button type="button" variant="outline" disabled={disabled || busy} onClick={() => input.current?.click()}>
        {busy ? <Loader2Icon className="animate-spin" /> : <ImagePlusIcon />} {t("addImage")}
      </Button>
    </>
  )
}
