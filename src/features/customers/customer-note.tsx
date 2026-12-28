"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useMutation } from "convex/react"
import { useTranslations } from "next-intl"
import { useId } from "react"
import { useForm, useWatch } from "react-hook-form"
import { toast } from "sonner"
import { api } from "../../../convex/_generated/api"
import type { Id } from "../../../convex/_generated/dataModel"
import { NOTE_MAX } from "../../../convex/lib/salesRecords/customerInsights"
import { Button } from "@/components/ui/button"
import { Field } from "@/components/ui/field"
import { Textarea } from "@/components/ui/textarea"
import { useErrorMessage } from "@/lib/use-error-message"
import { noteSchema, type NoteFormValues } from "./schemas"

/**
 * The customer's private note (owner and Managers): up to 500 characters, a
 * reminder not to save sensitive details. Saving an empty note removes it.
 */
export function CustomerNote({ customerId, note }: { customerId: Id<"customers">; note: string }) {
  const t = useTranslations("Customers.note")
  const tv = useTranslations("Customers.validation")
  const id = useId()
  const errorMessage = useErrorMessage()
  const setNote = useMutation(api.customers.setNote)
  const form = useForm<NoteFormValues>({
    resolver: zodResolver(noteSchema(tv)),
    defaultValues: { note },
  })
  const { errors, isSubmitting, isDirty } = form.formState
  const length = useWatch({ control: form.control, name: "note" }).length

  async function submit(values: NoteFormValues) {
    try {
      await setNote({ customerId, note: values.note })
      form.reset({ note: values.note.trim() })
      toast.success(values.note.trim() === "" ? t("removed") : t("saved"))
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  return (
    <form onSubmit={(event) => void form.handleSubmit(submit)(event)} className="flex flex-col gap-2" noValidate>
      <Field id={id} label={t("label")} error={errors.note?.message} help={t("reminder")}>
        {(props) => <Textarea rows={4} autoComplete="off" placeholder={t("placeholder")} {...props} {...form.register("note")} />}
      </Field>
      <div className="flex items-center justify-between gap-2">
        <span className={length > NOTE_MAX ? "text-xs text-destructive" : "text-xs text-muted-foreground"} aria-live="polite">
          {t("count", { count: length, max: NOTE_MAX })}
        </span>
        <Button type="submit" variant="outline" disabled={isSubmitting || !isDirty}>
          {t("save")}
        </Button>
      </div>
    </form>
  )
}
