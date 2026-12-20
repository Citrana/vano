import { CHANGE_STATUSES } from "../../../../convex/lib/changeRequests"
import type { TableSpec } from "../../../components/data-table/url-state"

/** /admin/template-requests URL keys (read by the attention card and notifications). Pending by default. */
export const TEMPLATE_REQUESTS_SPEC = {
  filters: [
    { kind: "select", key: "status", options: CHANGE_STATUSES, default: "pending" },
    { kind: "dateRange", fromKey: "from", toKey: "to" },
  ],
  order: "desc",
} as const satisfies TableSpec
