"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { AlertTriangleIcon } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useState } from "react"
import { Controller, useForm, useWatch } from "react-hook-form"
import { toast } from "sonner"
import { z } from "zod"
import type { Id } from "../../../convex/_generated/dataModel"
import { CATEGORY_KEYS, type Category } from "../../../convex/lib/catalog"
import {
  BUNDLE_NAME_MAX,
  BUNDLE_NAME_MIN,
  BUNDLE_QUANTITY_MAX,
  BUNDLE_QUANTITY_MIN,
  bundleNameProblem,
  bundlePriceProblem,
  bundleQuantityProblem,
  bundleScheduleProblem,
  bundleWarning,
} from "../../../convex/lib/bundles/rules"
import type { BundleGroup, BundleSource } from "../../../convex/lib/bundles/validators"
import { errorCodeOf, type ErrorCode } from "../../../convex/lib/errors"
import { formatMoney, minorToInput, parseMoneyToMinor, type Currency } from "../../../convex/lib/money"
import { Button } from "@/components/ui/button"
import { Card, CardTitle } from "@/components/ui/card"
import { Field } from "@/components/ui/field"
import { FormProblems } from "@/components/ui/form-problems"
import { Input } from "@/components/ui/input"
import { MoneyInput } from "@/components/ui/money-input"
import { NativeSelect } from "@/components/ui/native-select"
import { RequiredFieldsHint } from "@/components/ui/required-fields-hint"
import { ChoiceGroup } from "@/features/shop-looks/editor/choice-group"
import { ScheduleFields, useNow } from "@/features/shop-looks/editor/schedule-fields"
import { ProductPicker } from "@/features/sales/product-picker"
import { problemLabels } from "@/features/sales/problem-labels"

export type BundleProduct = {
  _id: string
  name: string
  price: number
  salePrice: number
  category: Category
  soldOut: boolean
  coverUrl: string | null
  notSelling: boolean
}

export type BundleSubmit = {
  name: string
  quantity: number
  price: number
  group: BundleGroup
  source: BundleSource
  startsAt?: number
  endsAt?: number
}

const SOURCES: readonly BundleSource[] = ["products", "category", "notSelling"]

const FIELD_OF: Partial<Record<ErrorCode, keyof FormValues>> = {
  BUNDLE_INVALID: "name",
  BUNDLE_NO_PRODUCTS: "productIds",
  BUNDLE_SCHEDULE_INVALID: "endsAt",
}

type TS = ReturnType<typeof useTranslations<"Bundles.form">>

function schema(ts: TS, now: () => number) {
  return z
    .object({
      name: z.string().refine((n) => bundleNameProblem(n) === null, ts("nameLength", { min: BUNDLE_NAME_MIN, max: BUNDLE_NAME_MAX })),
      source: z.enum(["products", "category", "notSelling"]),
      quantity: z.number(),
      price: z.string(),
      productIds: z.array(z.string()),
      category: z.union([z.enum(CATEGORY_KEYS), z.literal("")]),
      startsAt: z.number().optional(),
      endsAt: z.number().optional(),
    })
    .superRefine((v, ctx) => {
      if (bundleQuantityProblem(v.quantity) !== null) {
        ctx.addIssue({ code: "custom", path: ["quantity"], message: ts("quantityRange", { min: BUNDLE_QUANTITY_MIN, max: BUNDLE_QUANTITY_MAX }) })
      }
      const price = parseMoneyToMinor(v.price.trim())
      if (price === null || bundlePriceProblem(price, v.quantity) !== null) {
        ctx.addIssue({ code: "custom", path: ["price"], message: ts("priceInvalid") })
      }
      if (v.source === "category" ? v.category === "" : v.productIds.length < v.quantity) {
        ctx.addIssue({
          code: "custom",
          path: [v.source === "category" ? "category" : "productIds"],
          message: v.source === "category" ? ts("chooseCategory") : ts("chooseEnough", { count: v.quantity }),
        })
      }
      if (v.endsAt !== undefined && v.endsAt <= now()) ctx.addIssue({ code: "custom", path: ["endsAt"], message: ts("scheduleInvalid") })
      else if (bundleScheduleProblem({ startsAt: v.startsAt, endsAt: v.endsAt }, now()) !== null) {
        ctx.addIssue({ code: "custom", path: ["endsAt"], message: ts("scheduleInvalid") })
      }
    })
}
type FormValues = z.infer<ReturnType<typeof schema>>

/**
 * Create or edit a bundle (CLAUDE.md "Bundles"): "any N items from a group
 * for one price". The group is chosen products, one category or the
 * "Not selling" items (a snapshot of those products, editable); dates are
 * optional. A warning (never a block) says when the price isn't lower than
 * the N cheapest items. The server runs the same pure rules again.
 */
export function BundleEditor({
  currency,
  categories,
  products,
  initial,
  onSubmit,
}: {
  currency: Currency
  categories: readonly Category[]
  products: readonly BundleProduct[]
  initial: { name: string; quantity: number; price: number; group: BundleGroup; source: BundleSource; startsAt: number; endsAt: number | null } | null
  onSubmit: (values: BundleSubmit) => Promise<void>
}) {
  const t = useTranslations("Bundles.form")
  const te = useTranslations("Errors")
  const tc = useTranslations("Categories")
  const tCommon = useTranslations("Common")
  const locale = useLocale()
  const now = useNow()
  const [saving, setSaving] = useState(false)
  const money = (minor: number) => formatMoney(minor, currency, locale)

  const form = useForm<FormValues>({
    resolver: zodResolver(schema(t, () => now)),
    defaultValues: {
      name: initial?.name ?? "",
      source: initial?.source ?? "products",
      quantity: initial?.quantity ?? 3,
      price: initial ? minorToInput(initial.price) : "",
      productIds: initial?.group.kind === "products" ? initial.group.productIds : [],
      category: initial?.group.kind === "category" ? initial.group.category : "",
      startsAt: initial?.startsAt && initial.startsAt > now ? initial.startsAt : undefined,
      endsAt: initial?.endsAt ?? undefined,
    },
  })
  const { register, control, setValue, setError, formState } = form
  const { errors } = formState
  const values = useWatch({ control }) as FormValues
  const again = formState.isSubmitted

  const problems = problemLabels(
    errors,
    { name: t("name"), quantity: t("quantity"), price: t("price"), productIds: t("which"), category: t("category"), endsAt: t("whenTitle") },
    ["name", "quantity", "price", "productIds", "category", "endsAt"],
  )

  const shown = values.source === "notSelling" ? products.filter((p) => p.notSelling) : products
  const members =
    values.source === "category" ? products.filter((p) => p.category === values.category) : products.filter((p) => values.productIds.includes(p._id))
  const price = parseMoneyToMinor((values.price ?? "").trim())
  const warning = price !== null ? bundleWarning(members.filter((p) => !p.soldOut).map((p) => p.salePrice), values.quantity, price) : null

  async function submit(v: FormValues) {
    setSaving(true)
    try {
      const group: BundleGroup =
        v.source === "category"
          ? { kind: "category", category: v.category as Category, excludedIds: [] }
          : { kind: "products", productIds: v.productIds as Id<"products">[] }
      await onSubmit({
        name: v.name.trim(),
        quantity: v.quantity,
        price: parseMoneyToMinor(v.price.trim())!,
        group,
        source: v.source,
        startsAt: v.startsAt,
        endsAt: v.endsAt,
      })
    } catch (error) {
      const code = errorCodeOf(error)
      const field = code ? FIELD_OF[code] : undefined
      if (code && field) setError(field, { message: te(code) }, { shouldFocus: true })
      else toast.error(code ? te(code) : te("UNKNOWN"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form noValidate onSubmit={form.handleSubmit(submit)} className="flex flex-col gap-6">
      <Card className="gap-5">
        <RequiredFieldsHint />
        <Field id="bundle-name" label={t("name")} required error={errors.name?.message}>
          {(p) => <Input {...p} maxLength={BUNDLE_NAME_MAX} placeholder={t("namePlaceholder")} {...register("name")} />}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="bundle-quantity" label={t("quantity")} required error={errors.quantity?.message} help={t("quantityHint")}>
            {(p) => (
              <NativeSelect {...p} value={values.quantity} onChange={(e) => setValue("quantity", Number(e.target.value), { shouldValidate: again })}>
                {Array.from({ length: BUNDLE_QUANTITY_MAX - BUNDLE_QUANTITY_MIN + 1 }, (_, i) => BUNDLE_QUANTITY_MIN + i).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </NativeSelect>
            )}
          </Field>
          <Field id="bundle-price" label={t("price")} required error={errors.price?.message}>
            {(p) => (
              <MoneyInput
                {...p}
                currency={currency}
                placeholder="0"
                value={values.price ?? ""}
                onChange={(e) => setValue("price", e.target.value, { shouldValidate: again })}
              />
            )}
          </Field>
        </div>
        {warning ? (
          <p role="status" className="flex items-start gap-2 text-sm text-tag-warning-foreground">
            <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
            {t("notLowerWarning", { count: values.quantity })}
          </p>
        ) : null}
      </Card>

      <Card className="gap-5">
        <CardTitle className="text-base">{t("whichTitle")}</CardTitle>
        <ChoiceGroup
          label={t("which")}
          value={values.source}
          onChange={(source: BundleSource) => {
            setValue("source", source)
            // The Not selling group is a snapshot: start with all of those products ticked.
            if (source === "notSelling") setValue("productIds", products.filter((p) => p.notSelling).map((p) => p._id))
          }}
          options={SOURCES.map((s) => ({ value: s, label: t(`sources.${s}`) }))}
        />
        {values.source === "category" ? (
          <Field id="bundle-category" label={t("category")} required error={errors.category?.message}>
            {(p) => (
              <NativeSelect {...p} value={values.category} onChange={(e) => setValue("category", e.target.value as FormValues["category"], { shouldValidate: again })}>
                <option value="">{t("chooseCategoryOption")}</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {tc(c)}
                  </option>
                ))}
              </NativeSelect>
            )}
          </Field>
        ) : shown.length === 0 ? (
          <p className="text-sm text-muted-foreground">{values.source === "notSelling" ? t("noNotSelling") : t("noProducts")}</p>
        ) : (
          <>
            {values.source === "notSelling" ? <p className="text-sm text-muted-foreground">{t("notSellingHint")}</p> : null}
            <ProductPicker
              label={t("chooseProducts")}
              products={shown}
              selected={values.productIds}
              onChange={(ids) => setValue("productIds", ids, { shouldValidate: again })}
              price={(p) => money((p as BundleProduct).salePrice)}
              invalid={errors.productIds !== undefined}
            />
            {errors.productIds ? (
              <p role="alert" className="text-xs text-destructive">
                {errors.productIds.message}
              </p>
            ) : null}
          </>
        )}
        <p role="status" className="text-sm text-muted-foreground">
          {t("inGroup", { count: members.filter((p) => !p.soldOut).length })}
        </p>
      </Card>

      <Card className="gap-5">
        <CardTitle className="text-base">{t("whenTitle")}</CardTitle>
        <Controller
          control={control}
          name="endsAt"
          render={() => (
            <ScheduleFields
              schedule={{ startsAt: values.startsAt, endsAt: values.endsAt }}
              disabled={false}
              now={now}
              onCommit={(d) => {
                setValue("startsAt", d.startsAt)
                setValue("endsAt", d.endsAt, { shouldValidate: again })
              }}
            />
          )}
        />
        {errors.endsAt ? (
          <p role="alert" className="text-xs text-destructive">
            {errors.endsAt.message}
          </p>
        ) : null}
      </Card>

      <div data-sticky-footer className="sticky bottom-[var(--bottom-bar,0px)] -mx-4 flex flex-col items-stretch gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 sm:items-start">
        <FormProblems fields={problems} />
        <Button type="submit" size="lg" disabled={saving} className="w-full sm:w-auto">
          {saving ? tCommon("saving") : initial ? t("saveChanges") : t("publish")}
        </Button>
      </div>
    </form>
  )
}

