import { HISTORY_FILTERS } from "../../../convex/lib/paymentHistory"
import type { TableSpec } from "../../components/data-table/url-state"

/** /dashboard/plan/history URL keys (the shared list, CLAUDE.md "UI"): the status pill, page and page size. */
export const PAYMENTS_SPEC = {
  filters: [{ kind: "select", key: "status", options: HISTORY_FILTERS }],
  pageSizes: [10, 20, 50],
} as const satisfies TableSpec
