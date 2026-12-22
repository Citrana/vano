"use client"

import { useMutation, useQuery } from "convex/react"
import { useTranslations } from "next-intl"
import { toast } from "sonner"
import { api } from "../../../convex/_generated/api"
import { Card, CardTitle } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { useErrorMessage } from "@/lib/use-error-message"

/** Seller setting: which Shopvano campaign emails they want. Account emails (codes, receipts, team invites…) always come. */
export function EmailPreferencesCard() {
  const t = useTranslations("EmailPreferences")
  const prefs = useQuery(api.emailPreferences.mine, {})
  const setMine = useMutation(api.emailPreferences.setMine)
  const errorMessage = useErrorMessage()
  if (!prefs) return null

  async function change(next: { marketing: boolean; tips: boolean }) {
    try {
      await setMine(next)
      toast.success(t("saved"))
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  return (
    <Card>
      <div className="flex flex-col gap-1">
        <CardTitle>{t("title")}</CardTitle>
        <p className="text-xs text-muted-foreground">{t("help")}</p>
      </div>
      {(["marketing", "tips"] as const).map((key) => (
        <div key={key} className="flex items-center justify-between gap-4">
          <div className="flex flex-col">
            <span id={`pref-${key}`} className="text-sm font-medium">{t(`${key}.label`)}</span>
            <span className="text-xs text-muted-foreground">{t(`${key}.help`)}</span>
          </div>
          <Switch aria-labelledby={`pref-${key}`} checked={prefs[key]} onCheckedChange={(checked) => change({ ...prefs, [key]: checked })} />
        </div>
      ))}
    </Card>
  )
}
