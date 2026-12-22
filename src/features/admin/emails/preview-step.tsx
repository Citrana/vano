"use client"

import { useMutation, useQuery } from "convex/react"
import { MailIcon, MonitorIcon, SmartphoneIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"
import { api } from "../../../../convex/_generated/api"
import type { CampaignType } from "../../../../convex/lib/campaigns/types"
import type { CampaignContent } from "../../../../convex/lib/campaigns/types"
import { Button } from "@/components/ui/button"
import { useErrorMessage } from "@/lib/use-error-message"

/** Step 3: the email as a recipient gets it (same code as the real send), and "Send test to me". */
export function PreviewStep({ content, type }: { content: CampaignContent; type: CampaignType }) {
  const t = useTranslations("AdminEmails.preview")
  const [language, setLanguage] = useState<"en" | "fr">("en")
  const [phone, setPhone] = useState(true)
  const preview = useQuery(api.admin.campaigns.preview, { content, type, language })
  const sendTest = useMutation(api.admin.campaigns.sendTest)
  const errorMessage = useErrorMessage()
  const [sending, setSending] = useState(false)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        {(["en", "fr"] as const).map((l) => (
          <Button key={l} type="button" variant={language === l ? "default" : "outline"} aria-pressed={language === l} onClick={() => setLanguage(l)}>
            {l === "en" ? "English" : "Français"}
          </Button>
        ))}
        <div className="ml-auto flex gap-1">
          <Button type="button" variant={phone ? "default" : "outline"} size="icon" aria-label={t("phone")} aria-pressed={phone} onClick={() => setPhone(true)}>
            <SmartphoneIcon />
          </Button>
          <Button type="button" variant={!phone ? "default" : "outline"} size="icon" aria-label={t("desktop")} aria-pressed={!phone} onClick={() => setPhone(false)}>
            <MonitorIcon />
          </Button>
        </div>
      </div>
      {preview && preview.language !== language ? <p className="text-xs text-muted-foreground">{t("fallback")}</p> : null}
      {preview ? <p className="text-sm"><span className="text-muted-foreground">{t("subject")}</span> {preview.subject}</p> : null}
      <div className="overflow-x-auto rounded-xl border bg-muted p-2">
        {preview ? (
          <iframe
            title={t("frameTitle")}
            sandbox=""
            srcDoc={preview.html}
            className="mx-auto h-[640px] w-full rounded-md bg-white"
            style={{ maxWidth: phone ? 390 : 680 }}
          />
        ) : (
          <div className="h-[640px]" />
        )}
      </div>
      <Button
        type="button"
        variant="outline"
        className="self-start"
        disabled={sending}
        onClick={async () => {
          setSending(true)
          try {
            const result = await sendTest({ content, type, language })
            toast.success(result.provider === "resend" ? t("testSent", { to: result.to }) : t("testLogged"))
          } catch (error) {
            toast.error(errorMessage(error))
          } finally {
            setSending(false)
          }
        }}
      >
        <MailIcon aria-hidden />
        {t("sendTest")}
      </Button>
    </div>
  )
}
