"use client"

import { CheckIcon, XIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { roleCapabilities, type CapabilityKey, type TeamRole } from "../../../convex/lib/team"

/**
 * What a team role can and cannot do, in plain words. Derived from the real
 * role permissions (`roleCapabilities`), so it never disagrees with the server.
 */
export function RoleCapabilities({ role }: { role: TeamRole }) {
  const t = useTranslations("TeamRoles")
  const { can, cannot } = roleCapabilities(role)
  return (
    <div className="flex flex-col gap-3 rounded-lg border bg-card p-3 text-sm" data-testid="role-capabilities">
      <CapabilityList title={t("canTitle")} keys={can} allowed label={(k) => t(`capabilities.${k}`)} />
      {cannot.length > 0 ? (
        <CapabilityList title={t("cannotTitle")} keys={cannot} label={(k) => t(`capabilities.${k}`)} />
      ) : null}
    </div>
  )
}

function CapabilityList({
  title,
  keys,
  allowed = false,
  label,
}: {
  title: string
  keys: CapabilityKey[]
  allowed?: boolean
  label: (key: CapabilityKey) => string
}) {
  if (keys.length === 0) return null
  const Icon = allowed ? CheckIcon : XIcon
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</p>
      <ul className="flex flex-col gap-1">
        {keys.map((key) => (
          <li key={key} className="flex items-start gap-2">
            <Icon aria-hidden className={allowed ? "mt-0.5 size-4 shrink-0 text-success" : "mt-0.5 size-4 shrink-0 text-destructive"} />
            <span>{label(key)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
