import { SUGGESTION_STATUSES } from "../../../../convex/lib/categorySuggestions"
import type { TableSpec } from "../../../components/data-table/url-state"

/** /admin/category-suggestions URL keys (read by the notification link). New ones by default. */
export const CATEGORY_SUGGESTIONS_SPEC = {
  filters: [{ kind: "select", key: "status", options: SUGGESTION_STATUSES, default: "new" }],
  order: "desc",
} as const satisfies TableSpec
