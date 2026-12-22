import { claimPath } from "../../../convex/lib/assisted"
import { invitePath, isInviteToken } from "../../../convex/lib/team"

/**
 * Where to go after signing in / up, from the link's `?next=` (e.g. a team
 * invite, CLAUDE.md "Team accounts"). Only an internal path is accepted:
 * one leading "/", no "//" or "\" (another site), no scheme, bounded.
 * Anything else is ignored. Pure, so server pages can call it.
 */
export function nextParam(value: string | string[] | undefined): string | undefined {
  if (typeof value !== "string" || value.length > 200) return undefined
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return undefined
  if (/[\s:]/.test(value)) return undefined
  return value
}

/**
 * The token in a `next` path: a team invite (`/join/<token>`) or the claim
 * link of a shop Shopvano set up (`/claim/<token>`, CLAUDE.md "Assisted
 * shops"). Sent with a sign-up so it works while sign-up is closed.
 */
export function inviteFromNext(next: string | undefined): string | undefined {
  for (const [prefix, path] of [
    ["/join/", invitePath],
    ["/claim/", claimPath],
  ] as const) {
    const token = next?.startsWith(prefix) ? next.slice(prefix.length) : undefined
    if (token !== undefined && isInviteToken(token) && path(token) === next) return token
  }
  return undefined
}

/** `/login?next=…` / `/signup?next=…`. */
export function withNext(path: "/login" | "/signup", next: string | undefined): string {
  return next ? `${path}?${new URLSearchParams({ next })}` : path
}
