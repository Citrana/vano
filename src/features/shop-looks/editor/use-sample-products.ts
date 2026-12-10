"use client"

import { useTranslations } from "next-intl"
import { useMemo } from "react"
import { DEMO_PRODUCTS } from "@/features/marketing/demo/demo-shop"
import type { PreviewProduct } from "./preview-body"

/** The demo shop's products, for previews of a shop with fewer than two products (`previewProducts`). */
export function useSampleProducts(): PreviewProduct[] {
  const td = useTranslations("Demo")
  return useMemo(
    () =>
      DEMO_PRODUCTS.map((p) => ({
        _id: p.id,
        name: td(`products.${p.id}.name`),
        price: p.price,
        category: p.category,
        soldOut: p.soldOut ?? false,
        coverUrl: p.photos[0].src,
        featured: p.featured ?? false,
        fewLeft: p.fewLeft ?? false,
        backInStock: p.backInStock ?? false,
      })),
    [td],
  )
}
