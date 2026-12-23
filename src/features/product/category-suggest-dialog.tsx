"use client"

import { useMutation } from "convex/react"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"
import { api } from "../../../convex/_generated/api"
import {
  cleanSuggestionName,
  suggestionNameProblem,
  SUGGESTION_NAME_MAX,
  SUGGESTION_NOTE_MAX,
} from "../../../convex/lib/categorySuggestions"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog"
import { Field } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { useErrorMessage } from "@/lib/use-error-message"

/** "Suggest a category": sends a request to admins (CLAUDE.md "Categories"); it never adds a category. */
export function CategorySuggestDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useTranslations("CategorySuggest")
  const tc = useTranslations("Common")
  const te = useTranslations("Errors")
  const suggest = useMutation(api.categorySuggestions.suggest)
  const errorMessage = useErrorMessage()
  const [name, setName] = useState("")
  const [note, setNote] = useState("")
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  async function submit(event: React.FormEvent) {
    // The dialog sits inside the product form's DOM tree in React: never submit that.
    event.preventDefault()
    event.stopPropagation()
    if (suggestionNameProblem(cleanSuggestionName(name)) !== null) {
      setError(te("CATEGORY_SUGGESTION_INVALID"))
      return
    }
    setBusy(true)
    try {
      await suggest({ name, note: note.trim() || undefined })
      toast.success(t("sent"))
      setName("")
      setNote("")
      setError(undefined)
      onOpenChange(false)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("body")}</DialogDescription>
          <Field id="suggest-name" label={t("name")} required error={error}>
            {(p) => (
              <Input {...p} value={name} maxLength={SUGGESTION_NAME_MAX} placeholder={t("namePlaceholder")} onChange={(e) => setName(e.target.value)} />
            )}
          </Field>
          <Field id="suggest-note" label={t("note")}>
            {(p) => <Textarea {...p} rows={3} value={note} maxLength={SUGGESTION_NOTE_MAX} onChange={(e) => setNote(e.target.value)} />}
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {tc("cancel")}
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? t("sending") : t("submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
