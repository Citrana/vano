"use client"

import { useState } from "react"
import { hourlyNow } from "../../../convex/lib/salesRecords/history"

/**
 * The `now` the sales queries take (queries never read the clock): fixed for
 * the life of the page and rounded to the hour, so the plan's history window
 * doesn't resubscribe on every render.
 */
export function useHistoryNow(): number {
  const [now] = useState(() => hourlyNow(Date.now()))
  return now
}
