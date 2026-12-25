"use client"

import { useQuery } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { useState } from "react"
import { api } from "../../../convex/_generated/api"
import type { PeriodKind } from "../../../convex/lib/analytics/period"
import type { Currency } from "../../../convex/lib/money"

export type AnalyticsData = FunctionReturnType<typeof api.analytics.summary>
/** A section that holds data (not hidden for the role, not locked by the plan). */
export type Open<P> = Exclude<P, null | { locked: true }>

/** The part's data, or null when the role never sees it or the plan lacks it. */
export function open<P extends { locked: boolean } | null>(part: P): Open<P> | null {
  return part === null || part.locked ? null : (part as Open<P>)
}

/**
 * The Analytics numbers for a period. The last answer stays on screen while
 * the next one loads (`loading`), so changing the period never flashes.
 */
export function useAnalytics(args: { now: number; from: string; to: string; period: PeriodKind; currency: Currency | null }) {
  const data = useQuery(api.analytics.summary, {
    now: args.now,
    from: args.from,
    to: args.to,
    period: args.period,
    currency: args.currency ?? undefined,
  })
  const [last, setLast] = useState<AnalyticsData | undefined>(data)
  if (data !== undefined && data !== last) setLast(data)
  return { data: data ?? last, loading: data === undefined && last !== undefined }
}
