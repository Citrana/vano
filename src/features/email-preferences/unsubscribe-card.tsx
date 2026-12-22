"use client"

import { useMutation } from "convex/react"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { api } from "../../../convex/_generated/api"
import { Button } from "@/components/ui/button"
import { Card, CardTitle } from "@/components/ui/card"
import { useErrorMessage } from "@/lib/use-error-message"

/**
 * Unsubscribe from marketing or tips emails. Nothing happens when the page
 * opens (mail scanners open links); the person confirms with one button.
 */
export function UnsubscribeCard({ token }: { token: string }) {
  const t = useTranslations("EmailPreferences.unsubscribe")
  const unsubscribe = useMutation(api.emailPreferences.unsubscribe)
  const errorMessage = useErrorMessage()
  const [state, setState] = useState<{ done: "marketing" | "tips" } | { error: string } | null>(null)
  const [busy, setBusy] = useState(false)

  return (
    <Card className="w-full max-w-md">
      {state && "done" in state ? (
        <>
          <CardTitle>{t("doneTitle")}</CardTitle>
          <p className="text-sm text-muted-foreground">{t(`done.${state.done}`)}</p>
          <p className="text-xs text-muted-foreground">{t("accountEmails")}</p>
        </>
      ) : (
        <>
          <CardTitle>{t("title")}</CardTitle>
          <p className="text-sm text-muted-foreground">{t("body")}</p>
          {state && "error" in state ? <p role="alert" className="text-sm text-destructive">{state.error}</p> : null}
          <Button
            type="button"
            disabled={busy || token === "preview"}
            onClick={async () => {
              setBusy(true)
              try {
                setState({ done: await unsubscribe({ token }) })
              } catch (error) {
                setState({ error: errorMessage(error) })
              } finally {
                setBusy(false)
              }
            }}
          >
            {t("button")}
          </Button>
          {token === "preview" ? <p className="text-xs text-muted-foreground">{t("previewNote")}</p> : null}
        </>
      )}
    </Card>
  )
}
