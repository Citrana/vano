/**
 * Old seller URLs that moved: Stats and Reports are now the Analytics page
 * (CLAUDE.md "Analytics"), and the merged menu pages live under their section
 * (Sales > Customers, Promotions, Settings > Shop / Team / Activity; Plan & billing is its own item at /dashboard/plan;
 * CLAUDE.md "Seller menu"). Query strings (`?upgrade=`, `?keep=`, `?open=`)
 * are kept by Next. Used by `next.config.ts`; permanent (308). A
 * report link for one month keeps its month: `?month=2026-10` opens that
 * month on the Analytics page.
 */
export const LEGACY_REDIRECTS = [
  {
    source: "/dashboard/reports",
    has: [{ type: "query" as const, key: "month", value: "(?<month>\\d{4}-(?:0[1-9]|1[0-2]))" }],
    destination: "/dashboard/analytics?period=month&date=:month-15",
    permanent: true,
  },
  { source: "/dashboard/reports", destination: "/dashboard/analytics", permanent: true },
  { source: "/dashboard/stats", destination: "/dashboard/analytics", permanent: true },
  { source: "/dashboard/customers", destination: "/dashboard/sales/customers", permanent: true },
  { source: "/dashboard/promotions/offers/bundles/:path*", destination: "/dashboard/promotions/bundles/:path*", permanent: true },
  { source: "/dashboard/offers/:path*", destination: "/dashboard/promotions/offers/:path*", permanent: true },
  { source: "/dashboard/discount-codes/:path*", destination: "/dashboard/promotions/discount-codes/:path*", permanent: true },
  { source: "/dashboard/billing/:path*", destination: "/dashboard/plan/:path*", permanent: true },
  { source: "/dashboard/settings/plan/:path*", destination: "/dashboard/plan/:path*", permanent: true },
  { source: "/dashboard/team", destination: "/dashboard/settings/team", permanent: true },
  { source: "/dashboard/activity", destination: "/dashboard/settings/activity", permanent: true },
] as const
