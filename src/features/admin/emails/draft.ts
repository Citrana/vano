import type { Id } from "../../../../convex/_generated/dataModel"
import {
  contentProblem,
  segmentProblem,
  PICKED_MAX,
  type LanguageProblem,
} from "../../../../convex/lib/campaigns/rules"
import type {
  CampaignAudience,
  CampaignBlock,
  CampaignContent,
  CampaignType,
  Segment,
} from "../../../../convex/lib/campaigns/types"

/** The editor's state (CLAUDE.md "Campaign emails"): the rules are the server's own (`convex/lib/campaigns/rules.ts`). */
export type PickedUser = { _id: Id<"users">; email: string }

export type AudienceDraft =
  | { kind: "user"; users: PickedUser[] }
  | { kind: "picked"; users: PickedUser[] }
  | { kind: "segment"; segment: Segment }

export type Draft = {
  type: CampaignType
  audience: AudienceDraft
  content: CampaignContent
}

export const EMPTY_CONTENT: CampaignContent = {
  en: { subject: "", blocks: [{ type: "text", text: "" }] },
  fr: { subject: "", blocks: [] },
}

export const EMPTY_DRAFT: Draft = {
  type: "marketing",
  audience: { kind: "segment", segment: {} },
  content: EMPTY_CONTENT,
}

/** The audience the server understands, or null while it is incomplete. */
export function toAudience(audience: AudienceDraft): CampaignAudience | null {
  if (audience.kind === "user") {
    return audience.users[0] ? { kind: "user", userId: audience.users[0]._id } : null
  }
  if (audience.kind === "picked") {
    return audience.users.length > 0 && audience.users.length <= PICKED_MAX
      ? { kind: "picked", userIds: audience.users.map((u) => u._id) }
      : null
  }
  return segmentProblem(audience.segment) ? null : { kind: "segment", segment: audience.segment }
}

export function fromAudience(audience: CampaignAudience, emails: Map<string, string>): AudienceDraft {
  if (audience.kind === "segment") return { kind: "segment", segment: audience.segment }
  const ids = audience.kind === "user" ? [audience.userId] : audience.userIds
  return { kind: audience.kind, users: ids.map((id) => ({ _id: id, email: emails.get(id) ?? "" })) }
}

export type Problem = { language: "en" | "fr"; problem: LanguageProblem } | null
export const problemOf = (content: CampaignContent): Problem => contentProblem(content)

/** An empty block of a kind, for the "Add" buttons. */
export function newBlock(type: CampaignBlock["type"]): CampaignBlock | null {
  if (type === "text") return { type: "text", text: "" }
  if (type === "button") return { type: "button", label: "", url: "https://" }
  return null
}
