import type { TableSpec } from "../../../components/data-table/url-state"

/** /admin/emails URL keys. Newest first. */
export const CAMPAIGNS_SPEC = {
  filters: [{ kind: "select", key: "status", options: ["draft", "scheduled", "sending", "done", "cancelled"] }],
  order: "desc",
} as const satisfies TableSpec
