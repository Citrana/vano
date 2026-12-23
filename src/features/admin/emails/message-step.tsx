"use client"

import { useTranslations } from "next-intl"
import { useState } from "react"
import { SUBJECT_MAX, languageProblem } from "../../../../convex/lib/campaigns/rules"
import type { CampaignContent } from "../../../../convex/lib/campaigns/types"
import type { Id } from "../../../../convex/_generated/dataModel"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { BlocksEditor } from "./blocks-editor"

/** Step 2: subject and blocks, English (required) and French (optional: recipients without it get English). */
export function MessageStep({
  content,
  onChange,
  urls,
  onUrl,
  showProblems,
}: {
  content: CampaignContent
  onChange: (content: CampaignContent) => void
  urls: Record<string, string>
  onUrl: (id: Id<"_storage">, url: string) => void
  showProblems: boolean
}) {
  const t = useTranslations("AdminEmails.message")
  const [language, setLanguage] = useState<"en" | "fr">("en")
  const current = content[language]
  const filled = content.fr.subject.trim() !== "" || content.fr.blocks.length > 0
  const problem = showProblems && (language === "en" || filled) ? languageProblem(current) : null

  return (
    <div className="flex flex-col gap-4">
      <div role="tablist" aria-label={t("language")} className="flex gap-2">
        {(["en", "fr"] as const).map((l) => (
          <Button key={l} type="button" role="tab" aria-selected={language === l} variant={language === l ? "default" : "outline"} onClick={() => setLanguage(l)}>
            {l === "en" ? "English" : "Français"}
          </Button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">{language === "en" ? t("englishHelp") : t("frenchHelp")}</p>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="subject">{t("subject")}</Label>
        <Input
          id="subject"
          value={current.subject}
          maxLength={SUBJECT_MAX}
          aria-invalid={problem === "subject"}
          onChange={(e) => onChange({ ...content, [language]: { ...current, subject: e.target.value } })}
        />
        <p className="text-xs text-muted-foreground">{t("subjectHelp")}</p>
      </div>
      <BlocksEditor
        blocks={current.blocks}
        urls={urls}
        onUrl={onUrl}
        showProblems={showProblems}
        onChange={(blocks) => onChange({ ...content, [language]: { ...current, blocks } })}
      />
      {problem === "subject" || problem === "empty" || problem === "tooMany" ? (
        <p role="alert" className="text-sm text-destructive">{t(`problem.${problem}`)}</p>
      ) : null}
    </div>
  )
}
