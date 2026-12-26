"use client"

import { AlertTriangleIcon } from "lucide-react"
import { useTranslations } from "next-intl"

/**
 * Names the fields that stop a form from being submitted. Drawn right above
 * the submit button so it is seen even when the field itself is scrolled away.
 */
function FormProblems({ fields }: { fields: readonly string[] }) {
  const t = useTranslations("Common")
  if (fields.length === 0) return null
  return (
    <p role="alert" className="flex items-start gap-2 text-sm text-destructive">
      <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
      {t("formProblems", { fields: fields.join(", ") })}
    </p>
  )
}

export { FormProblems }
