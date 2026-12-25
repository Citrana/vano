/** The Record a sale page itself: the floating button is hidden there. */
export const RECORD_PAGE = "/dashboard/sales/record"

/**
 * Whether the floating "Record a sale" button shows: only to people who may
 * record (`ownSales.manage`, known), and not on the Record a sale page.
 * Hiding is never security: `salesRecords.record` checks again. Pure.
 */
export function fabVisible(pathname: string | null, access: { ready: boolean; allowed: boolean }): boolean {
  if (!access.ready || !access.allowed) return false
  return !(pathname === RECORD_PAGE || pathname?.startsWith(`${RECORD_PAGE}/`))
}
