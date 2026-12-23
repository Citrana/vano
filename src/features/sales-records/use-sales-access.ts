"use client"

import { useQuery } from "convex/react"
import { api } from "../../../convex/_generated/api"

/**
 * Whether the viewer may record sales (`ownSales.manage`). Recording sales is
 * on every plan, so no plan check: hiding a button is never security (the
 * server checks again). `ready` = the viewer is known, so nothing flashes.
 */
export function useSalesAccess() {
  const viewer = useQuery(api.users.viewer, {})
  return { ready: viewer !== undefined, allowed: viewer?.permissions.includes("ownSales.manage") ?? false }
}
