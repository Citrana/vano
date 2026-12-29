"use client"

import { useSearchParams } from "next/navigation"
import { useCallback } from "react"

/**
 * The details panel's open record lives in the address (`?open=<id>`), next to
 * the list's own `?status=`. Writes use `history.replaceState`, which Next keeps
 * in sync with `useSearchParams` (same as `useTableState`).
 */
export function useOpenPanel() {
  const open = useSearchParams().get("open")
  const set = useCallback((id: string | null) => {
    const url = new URL(window.location.href)
    if (id === null) url.searchParams.delete("open")
    else url.searchParams.set("open", id)
    window.history.replaceState(null, "", url)
  }, [])
  return { open, openRow: set, closeRow: useCallback(() => set(null), [set]) }
}
