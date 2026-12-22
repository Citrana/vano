"use client"

import { useQuery } from "convex/react"
import { XIcon } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useMemo, useState } from "react"
import { api } from "../../../../convex/_generated/api"
import { PICKED_MAX } from "../../../../convex/lib/campaigns/rules"
import type { CampaignType, Segment } from "../../../../convex/lib/campaigns/types"
import { Button } from "@/components/ui/button"
import { Card, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import { countryOptions } from "@/features/shop/countries"
import { toAudience, type AudienceDraft, type Draft, type PickedUser } from "./draft"

const TYPES: CampaignType[] = ["marketing", "tips", "notice"]
const KINDS = ["segment", "picked", "user"] as const

/** Step 1: the kind of email and who gets it, with the live count. */
export function AudienceStep({ draft, onChange }: { draft: Draft; onChange: (draft: Draft) => void }) {
  const t = useTranslations("AdminEmails.audience")
  const { audience } = draft

  function setKind(kind: (typeof KINDS)[number]) {
    onChange({ ...draft, audience: kind === "segment" ? { kind, segment: {} } : { kind, users: [] } })
  }

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardTitle>{t("typeTitle")}</CardTitle>
        <div className="flex flex-col gap-2" role="radiogroup" aria-label={t("typeTitle")}>
          {TYPES.map((type) => (
            <label key={type} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md border p-3 has-[:checked]:border-ring">
              <input type="radio" name="type" className="mt-1" checked={draft.type === type} onChange={() => onChange({ ...draft, type })} />
              <span className="flex flex-col">
                <span className="text-sm font-medium">{t(`types.${type}`)}</span>
                <span className="text-xs text-muted-foreground">{t(`typeHelp.${type}`)}</span>
              </span>
            </label>
          ))}
        </div>
      </Card>

      <Card>
        <CardTitle>{t("whoTitle")}</CardTitle>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="audience-kind">{t("kind")}</Label>
          <NativeSelect id="audience-kind" value={audience.kind} onChange={(e) => setKind(e.target.value as (typeof KINDS)[number])}>
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {t(`kinds.${k}`)}
              </option>
            ))}
          </NativeSelect>
        </div>
        {audience.kind === "segment" ? (
          <SegmentFields segment={audience.segment} onChange={(segment) => onChange({ ...draft, audience: { kind: "segment", segment } })} />
        ) : (
          <UserPicker audience={audience} onChange={(a) => onChange({ ...draft, audience: a })} />
        )}
        <AudienceCount draft={draft} />
      </Card>
    </div>
  )
}

function SegmentFields({ segment, onChange }: { segment: Segment; onChange: (segment: Segment) => void }) {
  const t = useTranslations("AdminEmails.audience.segment")
  const locale = useLocale()
  const countries = useMemo(() => countryOptions(locale), [locale])
  const set = <K extends keyof Segment>(key: K, value: Segment[K] | "") =>
    onChange({ ...segment, [key]: value === "" ? undefined : value })

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="seg-plan">{t("plan")}</Label>
        <NativeSelect id="seg-plan" value={segment.plan ?? ""} onChange={(e) => set("plan", e.target.value as Segment["plan"] | "")}>
          <option value="">{t("any")}</option>
          <option value="free">{t("plans.free")}</option>
          <option value="pro">{t("plans.pro")}</option>
          <option value="business">{t("plans.business")}</option>
        </NativeSelect>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="seg-trial">{t("trial")}</Label>
        <NativeSelect id="seg-trial" value={segment.trial ?? ""} onChange={(e) => set("trial", e.target.value as Segment["trial"] | "")}>
          <option value="">{t("any")}</option>
          <option value="trialing">{t("trials.trialing")}</option>
          <option value="ended">{t("trials.ended")}</option>
          <option value="never">{t("trials.never")}</option>
        </NativeSelect>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="seg-country">{t("country")}</Label>
        <NativeSelect id="seg-country" value={segment.country ?? ""} onChange={(e) => set("country", e.target.value)}>
          <option value="">{t("any")}</option>
          {[...countries.priority, ...countries.rest].map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="seg-city">{t("city")}</Label>
        <Input id="seg-city" value={segment.city ?? ""} maxLength={80} onChange={(e) => set("city", e.target.value)} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="seg-lang">{t("language")}</Label>
        <NativeSelect id="seg-lang" value={segment.language ?? ""} onChange={(e) => set("language", e.target.value as Segment["language"] | "")}>
          <option value="">{t("any")}</option>
          <option value="en">English</option>
          <option value="fr">Français</option>
        </NativeSelect>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="seg-inactive">{t("inactive")}</Label>
        <Input
          id="seg-inactive"
          type="number"
          inputMode="numeric"
          min={1}
          placeholder={t("inactivePlaceholder")}
          value={segment.inactiveDays ?? ""}
          onChange={(e) => set("inactiveDays", e.target.value === "" ? "" : Number(e.target.value))}
        />
      </div>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 sm:col-span-2">
        <Checkbox checked={segment.noProducts === true} onCheckedChange={(checked) => set("noProducts", checked ? true : "")} />
        <span className="text-sm">{t("noProducts")}</span>
      </label>
    </div>
  )
}

function UserPicker({ audience, onChange }: { audience: Extract<AudienceDraft, { users: PickedUser[] }>; onChange: (a: AudienceDraft) => void }) {
  const t = useTranslations("AdminEmails.audience")
  const [search, setSearch] = useState("")
  const found = useQuery(api.admin.campaigns.findUsers, search.trim().length >= 2 ? { search } : "skip")
  const single = audience.kind === "user"
  const add = (user: PickedUser) => {
    if (audience.users.some((u) => u._id === user._id)) return
    onChange({ ...audience, users: single ? [user] : [...audience.users, user].slice(0, PICKED_MAX) })
    setSearch("")
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="user-search">{single ? t("findOne") : t("findMany", { max: PICKED_MAX })}</Label>
        <Input id="user-search" type="search" value={search} placeholder={t("searchPlaceholder")} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {found && found.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {found.map((u) => (
            <li key={u._id}>
              <Button type="button" variant="outline" className="h-auto min-h-11 w-full justify-start break-all py-2 text-left" onClick={() => add(u)}>
                {u.email}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {audience.users.length > 0 ? (
        <ul className="flex flex-wrap gap-2" aria-label={t("picked")}>
          {audience.users.map((u) => (
            <li key={u._id} className="flex items-center gap-1 rounded-full border bg-muted py-1 pr-1 pl-3 text-sm">
              <span className="break-all">{u.email}</span>
              <Button type="button" variant="ghost" size="icon" aria-label={t("removeUser", { email: u.email })} onClick={() => onChange({ ...audience, users: audience.users.filter((x) => x._id !== u._id) })}>
                <XIcon />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

/** "N people will get it" with a sample, how long it takes at the daily limit, and what is left out. */
export function AudienceCount({ draft }: { draft: Draft }) {
  const t = useTranslations("AdminEmails.audience")
  const audience = toAudience(draft.audience)
  const result = useQuery(api.admin.campaigns.audiencePreview, audience ? { audience, type: draft.type } : "skip")
  if (!audience) return <p className="text-sm text-muted-foreground">{t("incomplete")}</p>
  if (!result) return <p className="text-sm text-muted-foreground">{t("counting")}</p>
  return (
    <div className="flex flex-col gap-1 rounded-md bg-muted p-3 text-sm" aria-live="polite">
      <p className="font-medium">{t("count", { count: result.count })}</p>
      {result.count > 0 && result.days !== null && result.days > 1 ? <p className="text-xs text-muted-foreground">{t("days", { days: result.days })}</p> : null}
      {result.truncated ? <p className="text-xs text-muted-foreground">{t("truncated")}</p> : null}
      {result.sample.length > 0 ? <p className="text-xs break-all text-muted-foreground">{t("sample", { emails: result.sample.join(", ") })}</p> : null}
      <p className="text-xs text-muted-foreground">{t("excluded")}</p>
    </div>
  )
}
