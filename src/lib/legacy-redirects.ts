/**
 * Old seller URLs that moved (CLAUDE.md "Analytics"): Stats and Reports are
 * now the Analytics page. Used by `next.config.ts`; permanent (308). A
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
] as const
