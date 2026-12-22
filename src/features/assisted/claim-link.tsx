"use client"

import { CheckIcon, CopyIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useEffect, useState } from "react"
import { claimPath } from "../../../convex/lib/assisted"
import { Button } from "@/components/ui/button"
import { siteUrl } from "@/lib/site"

/** The full claim link for a token (shown once: only its hash is stored). */
export function claimUrl(token: string): string {
  return `${siteUrl()}${claimPath(token)}`
}

/** A fresh claim link with a Copy button. */
export function ClaimLink({ token }: { token: string }) {
  const t = useTranslations("Assisted.admin")
  const url = claimUrl(token)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      window.prompt(t("copyLink"), url)
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="truncate rounded-lg border bg-muted px-3 py-2.5 font-mono text-xs" title={url}>
        {url}
      </p>
      <Button variant="outline" onClick={copy}>
        {copied ? <CheckIcon /> : <CopyIcon />}
        {copied ? t("copied") : t("copyLink")}
      </Button>
    </div>
  )
}
