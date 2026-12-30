"use client"

import { useMutation, useQuery } from "convex/react"
import { AlertTriangleIcon, DownloadIcon, LockIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { api } from "../../../convex/_generated/api"
import { DEFAULT_QR, cleanQr, fixQrColors, qrFrameText, qrProblem, type QrDesign, type QrFrame } from "../../../convex/lib/shopQr"
import { PageTitle } from "@/components/shell/page-title"
import { ErrorState, LoadingState } from "@/components/states/states"
import { Button } from "@/components/ui/button"
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { PlanLockCard } from "@/features/billing/plan-lock-card"
import { displayShopUrl, qrUrl } from "@/lib/site"
import { useErrorMessage } from "@/lib/use-error-message"
import { cn } from "cn"
import { buildQrSvg, type Sheet } from "./qr-art"
import { downloadPng, downloadSvg, toDataUrl } from "./qr-export"

/** What the seller is typing: colours may be half-written hex until they scan. */
type Draft = Omit<QrDesign, "fg" | "bg"> & { fg: string; bg: string }

const FRAMES: QrFrame[] = ["none", "scan", "whatsapp"]

function ColorField({
  id,
  label,
  value,
  onChange,
  disabled,
}: {
  id: string
  label: string
  value: string
  onChange: (hex: string) => void
  disabled: boolean
}) {
  const valid = /^#[0-9a-f]{6}$/i.test(value)
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`${id}-hex`}>{label}</Label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={label}
          value={valid ? value : "#000000"}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          className="size-11 cursor-pointer rounded-md border bg-card p-1 focus-ring disabled:cursor-not-allowed disabled:opacity-50"
        />
        <Input
          id={`${id}-hex`}
          value={value}
          disabled={disabled}
          maxLength={7}
          spellCheck={false}
          onChange={(e) => onChange(e.target.value)}
          className="w-28 font-mono"
        />
      </div>
    </div>
  )
}

/** The shop QR code editor: live preview, colours, frame, name, logo, downloads (CLAUDE.md "Shop QR code"). */
export function QrPage() {
  const t = useTranslations("ShopQr")
  const errorMessage = useErrorMessage()
  const data = useQuery(api.shopQr.mine, {})
  const save = useMutation(api.shopQr.save)
  const [edits, setEdits] = useState<Draft | null>(null)
  const [logoData, setLogoData] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [busy, setBusy] = useState<Sheet | "svg" | null>(null)
  const [now] = useState(() => Date.now())

  // The saved design until the seller edits something.
  const draft: Draft | null = edits ?? data?.design ?? null

  const logoUrl = data?.logoUrl ?? null
  useEffect(() => {
    let live = true
    if (!logoUrl) return
    void toDataUrl(logoUrl).then((d) => live && setLogoData(d))
    return () => {
      live = false
    }
  }, [logoUrl])

  const slug = data?.slug
  const language = data?.language ?? "en"
  const design = draft ?? DEFAULT_QR
  const problem = qrProblem(design)
  const wantsLogo = design.logo && logoData !== null
  const frameText = qrFrameText(design.frame, language)

  const art = useMemo(() => {
    if (!slug || !data || problem) return null
    return (sheet: Sheet) =>
      buildQrSvg({
        url: qrUrl(slug),
        design: cleanQr({ ...design, logo: wantsLogo }),
        name: data.name,
        frameText,
        displayUrl: displayShopUrl(slug),
        logoDataUrl: logoData,
        sheet,
      })
  }, [slug, data, design, problem, wantsLogo, frameText, logoData])

  if (data === undefined) return <LoadingState />
  if (draft === null) return <LoadingState />
  if (!data) return <ErrorState />

  const locked = !data.canCustomize
  const dirty = JSON.stringify(draft) !== JSON.stringify(data.design)
  const preview = art?.("code") ?? null
  const patch = (next: Partial<Draft>) => setEdits({ ...draft, ...next })
  const baseName = data.slug

  async function onSave() {
    if (!draft) return
    setSaving(true)
    try {
      await save({ design: draft })
      toast.success(t("saved"))
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  async function download(sheet: Sheet) {
    if (!art) return
    setBusy(sheet)
    try {
      const { svg, width, height } = art(sheet)
      await downloadPng(svg, width, height, `${baseName}-qr${sheet === "code" ? "" : `-${sheet}`}.png`)
    } catch {
      toast.error(t("downloadFailed"))
    } finally {
      setBusy(null)
    }
  }

  function onSvg() {
    if (!art) return
    downloadSvg(art("code").svg, `${baseName}-qr.svg`)
  }

  const oldLinkActive = data.oldLinkEndsAt !== null && data.oldLinkEndsAt > now

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <PageTitle title={t("title")} subtitle={t("subtitle")} backHref="/dashboard/settings/shop" backLabel={t("back")} />

      {oldLinkActive ? (
        <p role="status" className="flex items-start gap-2 rounded-lg border bg-secondary p-3 text-sm">
          <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
          {t("oldLink", { date: new Date(data.oldLinkEndsAt!).toLocaleDateString() })}
        </p>
      ) : null}

      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="md:sticky md:top-20 md:self-start">
          <Card className="items-center gap-3">
            <div
              className={cn(
                "flex w-full max-w-sm items-center justify-center overflow-hidden rounded-lg border bg-muted p-3",
                problem && "opacity-60",
              )}
            >
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element -- generated data URL
                <img
                  src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(preview.svg)}`}
                  alt={t("previewAlt", { shop: data.name })}
                  className="h-auto w-full"
                />
              ) : (
                <p className="p-8 text-center text-sm text-muted-foreground">{t("noPreview")}</p>
              )}
            </div>
            <p className="max-w-full truncate font-mono text-xs text-muted-foreground">{displayShopUrl(data.slug)}</p>
          </Card>
        </div>

        <div className="flex flex-col gap-4">
          {locked ? (
            <PlanLockCard
              feature="qrShareImages"
              title={(plan) => t("lockTitle", { plan })}
              body={t("lockBody")}
              action={(plan) => t("lockAction", { plan })}
            />
          ) : null}

          <Card className="gap-4">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                {t("design")}
                {locked ? <LockIcon className="size-4 text-muted-foreground" aria-label={t("locked")} /> : null}
              </CardTitle>
              <CardDescription>{t("designHint")}</CardDescription>
            </CardHeader>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <ColorField id="qr-fg" label={t("qrColor")} value={draft.fg} disabled={locked} onChange={(fg) => patch({ fg })} />
              <ColorField id="qr-bg" label={t("bgColor")} value={draft.bg} disabled={locked} onChange={(bg) => patch({ bg })} />
            </div>
            {problem ? (
              <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
                <AlertTriangleIcon className="size-4 shrink-0 text-destructive" aria-hidden />
                <span className="min-w-0 flex-1 font-medium">{t("mayNotScan")}</span>
                <Button size="sm" variant="outline" onClick={() => patch(fixQrColors(draft))}>
                  {t("fixColors")}
                </Button>
              </div>
            ) : null}

            <fieldset className="flex flex-col gap-2" disabled={locked}>
              <legend className="mb-1 text-sm font-medium">{t("frame")}</legend>
              <div className="flex flex-wrap gap-2">
                {FRAMES.map((frame) => (
                  <button
                    key={frame}
                    type="button"
                    aria-pressed={draft.frame === frame}
                    disabled={locked}
                    onClick={() => patch({ frame })}
                    className={cn(
                      "min-h-11 rounded-full border px-4 text-sm font-medium focus-ring disabled:cursor-not-allowed disabled:opacity-50",
                      draft.frame === frame ? "chip-selected" : "bg-card",
                    )}
                  >
                    {t(`frames.${frame}`)}
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="flex min-h-11 items-center justify-between gap-3">
              <Label htmlFor="qr-name">{t("showName")}</Label>
              <Switch id="qr-name" checked={draft.showName} onCheckedChange={(showName) => patch({ showName })} />
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex min-h-11 items-center justify-between gap-3">
                <Label htmlFor="qr-logo">{t("showLogo")}</Label>
                <Switch
                  id="qr-logo"
                  checked={draft.logo && logoUrl !== null}
                  disabled={locked || logoUrl === null}
                  onCheckedChange={(logo) => patch({ logo })}
                />
              </div>
              <p className="text-xs text-muted-foreground">{logoUrl === null ? t("noLogo") : t("logoHint")}</p>
            </div>

            <Button onClick={onSave} disabled={!dirty || saving || problem !== null}>
              {t("save")}
            </Button>
          </Card>

          <Card className="gap-3">
            <CardHeader>
              <CardTitle>{t("downloads")}</CardTitle>
              <CardDescription>{problem ? t("blocked") : t("downloadsHint")}</CardDescription>
            </CardHeader>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Button variant="outline" disabled={!art || busy !== null} onClick={() => download("code")}>
                <DownloadIcon />
                {t("png")}
              </Button>
              <Button variant="outline" disabled={!art || busy !== null || locked} onClick={onSvg}>
                {locked ? <LockIcon /> : <DownloadIcon />}
                {t("svg")}
              </Button>
              {(["a4", "a5", "sticker"] as const).map((sheet) => (
                <Button key={sheet} variant="outline" disabled={!art || busy !== null || locked} onClick={() => download(sheet)}>
                  {locked ? <LockIcon /> : <DownloadIcon />}
                  {t(`sheets.${sheet}`)}
                </Button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">{t("changeLinkWarning")}</p>
          </Card>
        </div>
      </div>
    </div>
  )
}
