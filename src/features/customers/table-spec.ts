import type { TableSpec } from "../../components/data-table/url-state"

/** /dashboard/sales/customers: a searchable list, newest purchase first (the shared list, CLAUDE.md "UI"). */
export const CUSTOMERS_SPEC = { filters: [], order: "desc" } as const satisfies TableSpec
