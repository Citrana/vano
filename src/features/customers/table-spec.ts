import { SEGMENTS } from "../../../convex/lib/salesRecords/customerInsights"
import type { TableSpec } from "../../components/data-table/url-state"

/**
 * /dashboard/sales/customers: a searchable list, newest purchase first (no
 * sorting by column). The filter pills are the `segment` key in the address
 * ("" = All).
 */
export const CUSTOMERS_SPEC = {
  filters: [{ kind: "select", key: "segment", options: SEGMENTS.filter((s) => s !== "all") }],
} as const satisfies TableSpec
