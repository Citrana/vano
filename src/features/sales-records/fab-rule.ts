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

/** `localStorage` key: the floating button shrunk to its icon. */
export const FAB_COLLAPSED_KEY = "vano.recordFabCollapsed"

/** A stored value means collapsed only when it is exactly "1"; anything else is expanded. Pure. */
export function parseCollapsed(stored: string | null | undefined): boolean {
  return stored === "1"
}
