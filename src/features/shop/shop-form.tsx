"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { LockIcon, PaletteIcon } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useMemo, useRef, useState, type ReactNode } from "react"
import { Controller, useForm, useWatch } from "react-hook-form"
import { toast } from "sonner"
import type { CountryCode } from "libphonenumber-js"
import type { Id } from "../../../convex/_generated/dataModel"
import type { ProtectedField } from "../../../convex/lib/changeRequests"
import { LANGUAGES, LIMITS } from "../../../convex/lib/catalog"
import { errorCodeOf, type ErrorCode } from "../../../convex/lib/errors"
import { CURRENCIES } from "../../../convex/lib/money"
import { normalizeWhatsapp, splitWhatsapp } from "../../../convex/lib/phone"
import { SHOP_INFO_LIMITS, socialHandle, type Socials } from "../../../convex/lib/shopInfo"
import { slugify } from "../../../convex/lib/slug"
import Link from "next/link"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardTitle } from "@/components/ui/card"
import { Field } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { RequiredFieldsHint } from "@/components/ui/required-fields-hint"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { shopUrl } from "@/lib/site"
import { countryOptions } from "./countries"
import { timeZoneOptions } from "./time-zones"
import { DialCodeSelect } from "./dial-code-select"
import { LogoField } from "./logo-field"
import { shopSchema, type ShopFormValues } from "./schemas"
import { SlugStatus } from "./slug-status"
import { browserTimeZone } from "@/lib/local-time"

/** The form-only About and contact fields, sent as `openingHours`, `deliveryAreas` and `socials`. */
type InfoFields = "openingHours" | "deliveryAreas" | "instagram" | "tiktok" | "facebook"

/** What the form sends: `whatsappNumber` is full E.164 (dial code included). */
export type ShopSubmit = Omit<ShopFormValues, "logoId" | "description" | "whatsappCountry" | "timeZone" | InfoFields> & {
  description?: string
  timeZone?: string
  logoId?: Id<"_storage">
  openingHours?: string
  deliveryAreas?: string
  socials?: Socials
}

/** The form's initial values; About and contact are optional (onboarding doesn't ask for them). */
export type ShopInitial = Omit<ShopFormValues, "whatsappCountry" | "timeZone" | InfoFields> &
  Partial<Pick<ShopFormValues, InfoFields | "timeZone">>

const EMPTY_INFO: Pick<ShopFormValues, InfoFields> = {
  openingHours: "",
  deliveryAreas: "",
  instagram: "",
  tiktok: "",
  facebook: "",
}

/** Server error codes that belong to one field. */
const FIELD_OF: Partial<Record<ErrorCode, keyof ShopFormValues>> = {
  SLUG_INVALID: "slug",
  SLUG_RESERVED: "slug",
  SLUG_TAKEN: "slug",
  NAME_INVALID: "name",
  DESCRIPTION_TOO_LONG: "description",
  CITY_INVALID: "city",
  COUNTRY_INVALID: "country",
  PHONE_INVALID: "whatsappNumber",
  INFO_TOO_LONG: "openingHours",
  SOCIAL_INVALID: "instagram",
  TIME_ZONE_INVALID: "timeZone",
}

/**
 * Onboarding (`mode="create"`) and Shop settings (`mode="edit"`). In edit
 * mode the name, link and WhatsApp number are shown by `protectedField`
 * (read-only + change request) instead of inputs; they stay in the form
 * values unchanged, and the settings page doesn't send them.
 */
export function ShopForm({
  mode,
  initial,
  initialLogoUrl,
  protectedField,
  currencyLocked = false,
  submitLabel,
  onSubmit,
}: {
  mode: "create" | "edit"
  /** The stored shop; `whatsappNumber` is E.164 and is split for the form. */
  initial?: ShopInitial
  initialLogoUrl?: string | null
  /** Edit mode: renders a protected field (name, link, WhatsApp). */
  protectedField?: (field: ProtectedField) => ReactNode
  /** Edit mode: the currency is shown read-only (changed in the Currency card). */
  currencyLocked?: boolean
  /** Replaces the button's text (an admin creating an assisted shop). */
  submitLabel?: string
  onSubmit: (values: ShopSubmit) => Promise<void>
}) {
  const t = useTranslations("ShopForm")
  const tv = useTranslations("Validation")
  const te = useTranslations("Errors")
  const tCur = useTranslations("Currencies")
  const tLang = useTranslations("Languages")
  const tCommon = useTranslations("Common")
  const tOnb = useTranslations("Onboarding")
  const locale = useLocale()

  const form = useForm<ShopFormValues>({
    resolver: zodResolver(shopSchema(tv)),
    defaultValues: initial ? withSplitWhatsapp(initial) : {
      timeZone: browserTimeZone() ?? "",
      name: "",
      slug: "",
      currency: "USD",
      language: locale,
      description: "",
      whatsappNumber: "",
      whatsappCountry: "CD",
      city: "",
      country: "CD",
      logoId: undefined,
      ...EMPTY_INFO,
    },
  })
  const { register, control, formState, setValue, setError } = form
  const { errors, isSubmitting } = formState
  const [logoUrl, setLogoUrl] = useState<string | null>(initialLogoUrl ?? null)
  const [logoBusy, setLogoBusy] = useState(false)
  // The slug follows the name until the seller edits it (create only).
  const slugTouched = useRef(mode === "edit")
  // The dial code follows the shop's country until the seller picks one (create only).
  const dialTouched = useRef(mode === "edit")

  const [slug, description, whatsappCountry, currency, openingHours, deliveryAreas] = useWatch({
    control,
    name: ["slug", "description", "whatsappCountry", "currency", "openingHours", "deliveryAreas"],
  })
  const locked = mode === "edit" && protectedField !== undefined
  const countries = useMemo(() => countryOptions(locale), [locale])
  const initialZone = form.getValues("timeZone")
  const timeZones = useMemo(() => timeZoneOptions(initialZone), [initialZone])

  /** A pasted "+254 712…" switches the dial code and keeps the national part. */
  function splitInternational(value: string) {
    if (!value.trim().startsWith("+")) return
    if (normalizeWhatsapp(value) === null) return
    const { country: dial, national } = splitWhatsapp(value, whatsappCountry as CountryCode)
    dialTouched.current = true
    setValue("whatsappCountry", dial, { shouldValidate: true })
    setValue("whatsappNumber", national, { shouldValidate: true })
  }

  async function submit({ whatsappCountry: dial, openingHours, deliveryAreas, instagram, tiktok, facebook, ...values }: ShopFormValues) {
    const socials: Socials = {}
    for (const [network, raw] of [["instagram", instagram], ["tiktok", tiktok], ["facebook", facebook]] as const) {
      const handle = socialHandle(network, raw)
      if (handle) socials[network] = handle
    }
    try {
      await onSubmit({
        ...values,
        openingHours: openingHours || undefined,
        deliveryAreas: deliveryAreas || undefined,
        socials: Object.keys(socials).length > 0 ? socials : undefined,
        // Full E.164 so the server never guesses the country (schema checked it parses).
        whatsappNumber: normalizeWhatsapp(values.whatsappNumber, dial as CountryCode) ?? values.whatsappNumber,
        description: values.description || undefined,
        logoId: values.logoId as Id<"_storage"> | undefined,
        timeZone: values.timeZone || undefined,
      })
    } catch (error) {
      const code = errorCodeOf(error)
      const field = code ? FIELD_OF[code] : undefined
      if (code && field) setError(field, { message: te(code) }, { shouldFocus: true })
      else toast.error(code ? te(code) : te("UNKNOWN"))
    }
  }

  return (
    <form noValidate onSubmit={form.handleSubmit(submit)} className="flex flex-col gap-6">
      <Card className="gap-5">
        <CardTitle>{t("sectionShop")}</CardTitle>
        <RequiredFieldsHint />
        {locked ? (
          <>
            {protectedField("name")}
            {protectedField("slug")}
          </>
        ) : (
          <>
            <Field id="name" label={t("name")} required error={errors.name?.message}>
              {(p) => (
                <Input
                  {...p}
                  placeholder={t("namePlaceholder")}
                  maxLength={LIMITS.shopNameMax}
                  {...register("name", {
                    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
                      if (!slugTouched.current) setValue("slug", slugify(e.target.value))
                    },
                  })}
                />
              )}
            </Field>

            <Field
              id="slug"
              label={t("slug")}
              required
              help={<span className="break-all">{t("slugHelp", { url: shopUrl(slug || "…") })}</span>}
              error={errors.slug?.message}
            >
              {(p) => (
                <div className="flex flex-col gap-1.5">
                  <Input
                    {...p}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    maxLength={30}
                    {...register("slug", {
                      onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
                        slugTouched.current = true
                        setValue("slug", e.target.value.toLowerCase().replace(/\s+/g, "-"))
                      },
                    })}
                  />
                  <SlugStatus slug={slug} />
                </div>
              )}
            </Field>
          </>
        )}

        <div className="grid gap-5 sm:grid-cols-2">
          {currencyLocked ? (
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium">{t("currency")}</span>
              <p className="flex min-h-11 items-center gap-2 rounded-md border bg-muted px-3 text-sm md:min-h-9">
                <LockIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                {tCur(currency)}
              </p>
              <p className="text-xs text-muted-foreground">{t("currencyLocked")}</p>
            </div>
          ) : (
            <Field id="currency" label={t("currency")} required help={t("currencyHelp")}>
              {(p) => (
                <NativeSelect {...p} {...register("currency")}>
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {tCur(c)}
                    </option>
                  ))}
                </NativeSelect>
              )}
            </Field>
          )}
          <Field id="language" label={t("language")} required help={t("languageHelp")}>
            {(p) => (
              <NativeSelect {...p} {...register("language")}>
                {LANGUAGES.map((l) => (
                  <option key={l} value={l} lang={l}>
                    {tLang(l)}
                  </option>
                ))}
              </NativeSelect>
            )}
          </Field>
        </div>

        <Field
          id="description"
          label={t("description")}
          error={errors.description?.message}
          help={t("charCount", { count: description?.length ?? 0, max: LIMITS.shopDescriptionMax })}
        >
          {(p) => (
            <Textarea
              {...p}
              rows={3}
              maxLength={LIMITS.shopDescriptionMax}
              placeholder={t("descriptionPlaceholder")}
              {...register("description")}
            />
          )}
        </Field>

        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">{t("logo")}</span>
          <Controller
            control={control}
            name="logoId"
            render={({ field }) => (
              <LogoField
                previewUrl={logoUrl}
                onBusyChange={setLogoBusy}
                onChange={(value) => {
                  field.onChange(value?.storageId)
                  setLogoUrl(value?.url ?? null)
                }}
              />
            )}
          />
          <p className="text-xs text-muted-foreground">{t("logoHelp")}</p>
        </div>

        {mode === "edit" ? (
          <div id="look" className="flex scroll-mt-24 flex-col gap-2">
            <span className="text-sm font-medium">{t("lookLabel")}</span>
            <Link href="/dashboard/look" className={buttonVariants({ variant: "outline", className: "w-fit" })}>
              <PaletteIcon />
              {t("lookLink")}
            </Link>
            <p className="text-xs text-muted-foreground">{t("lookHelp")}</p>
          </div>
        ) : null}
      </Card>

      <Card className="gap-5">
        <CardTitle>{t("sectionContact")}</CardTitle>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="country" label={t("country")} required error={errors.country?.message}>
            {(p) => (
              <NativeSelect
                {...p}
                {...register("country", {
                  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => {
                    if (!dialTouched.current) setValue("whatsappCountry", e.target.value)
                  },
                })}
              >
                <option value="" disabled>
                  {t("chooseCountry")}
                </option>
                <optgroup label="—">
                  {countries.priority.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="A–Z">
                  {countries.rest.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </optgroup>
              </NativeSelect>
            )}
          </Field>
          <Field id="timeZone" label={t("timeZone")} help={t("timeZoneHint")} error={errors.timeZone?.message}>
            {(p) => (
              <NativeSelect {...p} {...register("timeZone")}>
                <option value="">—</option>
                {timeZones.map((zone) => (
                  <option key={zone} value={zone}>
                    {zone.replaceAll("_", " ")}
                  </option>
                ))}
              </NativeSelect>
            )}
          </Field>
          <Field id="city" label={t("city")} required error={errors.city?.message}>
            {(p) => (
              <Input {...p} autoComplete="address-level2" placeholder={t("cityPlaceholder")} {...register("city")} />
            )}
          </Field>
        </div>
        {locked ? (
          protectedField("whatsapp")
        ) : (
          <Field
            id="whatsappNumber"
            label={t("whatsapp")}
            required
            help={t("whatsappHelp")}
            error={errors.whatsappNumber?.message}
          >
            {(p) => (
              <div className="flex items-stretch">
                <DialCodeSelect
                  country={whatsappCountry}
                  label={t("whatsappCode")}
                  registration={register("whatsappCountry", { onChange: () => (dialTouched.current = true) })}
                />
                <Input
                  {...p}
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel-national"
                  className="rounded-l-none"
                  placeholder={t("whatsappPlaceholder")}
                  {...register("whatsappNumber", {
                    onBlur: (e: React.FocusEvent<HTMLInputElement>) => splitInternational(e.target.value),
                  })}
                />
              </div>
            )}
          </Field>
        )}
      </Card>

      {mode === "edit" ? (
        <Card className="gap-5">
          <div className="flex flex-col gap-1">
            <CardTitle id="about">{t("sectionAbout")}</CardTitle>
            <p className="text-sm text-muted-foreground">{t("aboutHelp")}</p>
          </div>
          <Field
            id="openingHours"
            label={t("openingHours")}
            error={errors.openingHours?.message}
            help={t("charCount", { count: openingHours?.length ?? 0, max: SHOP_INFO_LIMITS.openingHoursMax })}
          >
            {(p) => (
              <Input
                {...p}
                maxLength={SHOP_INFO_LIMITS.openingHoursMax}
                placeholder={t("openingHoursPlaceholder")}
                {...register("openingHours")}
              />
            )}
          </Field>
          <Field
            id="deliveryAreas"
            label={t("deliveryAreas")}
            error={errors.deliveryAreas?.message}
            help={t("charCount", { count: deliveryAreas?.length ?? 0, max: SHOP_INFO_LIMITS.deliveryAreasMax })}
          >
            {(p) => (
              <Input
                {...p}
                maxLength={SHOP_INFO_LIMITS.deliveryAreasMax}
                placeholder={t("deliveryAreasPlaceholder")}
                {...register("deliveryAreas")}
              />
            )}
          </Field>
          <div className="grid gap-5 sm:grid-cols-3">
            {(["instagram", "tiktok", "facebook"] as const).map((network) => (
              <Field key={network} id={network} label={t(`socials.${network}`)} error={errors[network]?.message}>
                {(p) => (
                  <Input
                    {...p}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder={t("socialPlaceholder")}
                    {...register(network)}
                  />
                )}
              </Field>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{t("socialsHelp")}</p>
        </Card>
      ) : null}

      {mode === "edit" ? (
        <Card className="gap-3">
          <Controller
            control={control}
            name="mixProducts"
            render={({ field }) => (
              <label className="flex items-start justify-between gap-4">
                <span className="flex flex-col gap-1">
                  <span className="text-sm font-medium">{t("mixProducts")}</span>
                  <span className="text-sm text-muted-foreground">{t("mixProductsHelp")}</span>
                </span>
                <Switch checked={field.value !== false} onCheckedChange={field.onChange} />
              </label>
            )}
          />
        </Card>
      ) : null}

      <div data-sticky-footer className="sticky bottom-[var(--bottom-bar,0px)] -mx-4 border-t bg-background/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
        <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={isSubmitting || logoBusy}>
          {submitLabel !== undefined && !isSubmitting
            ? submitLabel
            : isSubmitting
            ? mode === "create"
              ? tOnb("creating")
              : tCommon("saving")
            : mode === "create"
              ? tOnb("submit")
              : tCommon("save")}
        </Button>
      </div>
    </form>
  )
}

/** The stored E.164 number as a dial-code country + national number for the form. */
function withSplitWhatsapp(initial: ShopInitial): ShopFormValues {
  const { country, national } = splitWhatsapp(initial.whatsappNumber, initial.country as CountryCode)
  return {
    ...EMPTY_INFO,
    ...initial,
    timeZone: initial.timeZone || browserTimeZone() || "",
    whatsappNumber: national,
    whatsappCountry: country,
  }
}
