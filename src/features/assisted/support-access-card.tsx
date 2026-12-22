"use client"

import { useMutation, useQuery } from "convex/react"
import { LifeBuoyIcon } from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"
import { api } from "../../../convex/_generated/api"
import { SUPPORT_GRANT_DAYS } from "../../../convex/lib/assisted"
import { Card, CardTitle } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { useNow } from "@/features/billing/use-billing"
import { useErrorMessage } from "@/lib/use-error-message"

/**
 * "Let Shopvano help me" in Shop settings (CLAUDE.md "Assisted shops"): the
 * owner lets Shopvano support edit the shop for 7 days; they can turn it off at
 * once. Only the owner sees it.
 */
export function SupportAccessCard({ disabled = false }: { disabled?: boolean }) {
  const t = useTranslations("Assisted.access")
  const format = useFormatter()
  const errorMessage = useErrorMessage()
  const now = useNow()
  const status = useQuery(api.assistedShops.supportStatus, {})
  const enable = useMutation(api.assistedShops.enableSupport)
  const disable = useMutation(api.assistedShops.disableSupport)
  const [pending, setPending] = useState(false)
  if (!status?.isOwner) return null

  const on = status.until !== null && status.until > now

  async function toggle(next: boolean) {
    setPending(true)
    try {
      if (next) await enable({})
      else await disable({})
      toast.success(next ? t("enabled") : t("disabled"))
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setPending(false)
    }
  }

  return (
    <Card className="gap-3">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <CardTitle className="flex items-center gap-2">
            <LifeBuoyIcon className="size-4" aria-hidden />
            {t("title")}
          </CardTitle>
          <p className="text-sm text-muted-foreground">{t("body", { days: SUPPORT_GRANT_DAYS })}</p>
        </div>
        <Switch
          checked={on}
          disabled={disabled || pending}
          aria-label={t("title")}
          onCheckedChange={toggle}
        />
      </div>
      {on && status.until !== null ? (
        <p role="status" className="text-sm">
          {t("until", { date: format.dateTime(status.until, { dateStyle: "medium", timeStyle: "short" }) })}
        </p>
      ) : null}
      <p className="text-xs text-muted-foreground">{t("rules")}</p>
    </Card>
  )
}
