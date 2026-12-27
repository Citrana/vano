"use client"

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import { mixProducts } from "../../../convex/lib/mixProducts"

/**
 * The mixed product order of a live shop page (CLAUDE.md "Mixed product
 * order"). The live pages wrap the shop in `MixProvider`; previews, the
 * demo and the template gallery have none, so they keep the given order.
 * `useMixedOrder` is the one hook every template reads (through
 * `ShopSections` and `useListing`); the shuffle itself is `mixProducts`.
 */
const MixContext = createContext<{ slug: string } | null>(null)

export function MixProvider({ slug, enabled, children }: { slug: string; enabled: boolean; children: ReactNode }) {
  const value = useMemo(() => (enabled ? { slug } : null), [enabled, slug])
  return <MixContext.Provider value={value}>{children}</MixContext.Provider>
}

const memory = new Map<string, number>()

/**
 * The visit's seed: kept in the tab's session storage, so client
 * navigation and the back button keep the order; a reload (or a new tab)
 * draws a new one.
 */
export function visitSeed(slug: string): number {
  const key = `vano.mix.${slug}`
  const known = memory.get(key)
  if (known !== undefined) return known
  let seed: number | null = null
  try {
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined
    const stored = Number(window.sessionStorage.getItem(key))
    // Opening the page again on purpose (reload) mixes again; back / forward keep the order.
    if (Number.isFinite(stored) && stored > 0 && nav?.type !== "reload") seed = stored
    if (seed === null) {
      seed = Math.floor(Math.random() * 2 ** 32) || 1
      window.sessionStorage.setItem(key, String(seed))
    }
  } catch {
    seed = seed ?? (Math.floor(Math.random() * 2 ** 32) || 1)
  }
  memory.set(key, seed)
  return seed
}

/**
 * The products in this visit's mixed order (items with `mixFirst` stay
 * first). The first render, the server's and hydration's, keeps the given
 * order so the cached page is the same for everyone; the mix applies once
 * mounted.
 */
export function useMixedOrder<T extends { mixFirst?: boolean }>(products: T[]): T[] {
  const mix = useContext(MixContext)
  const slug = mix?.slug ?? null
  const [seed, setSeed] = useState<number | null>(null)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the seed only exists in the browser
    setSeed(slug === null ? null : visitSeed(slug))
  }, [slug])
  return useMemo(() => (seed === null ? products : mixProducts(products, seed, (p) => p.mixFirst === true)), [products, seed])
}
