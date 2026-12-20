"use client"

import type { ComponentType } from "react"
import type { TemplateId } from "../../../convex/lib/templates/registry"
import { ProductCard } from "@/features/public/product-card"
import type { ProductCardProps } from "@/features/public/shop-skin"
import { AuraCard } from "./aura/aura-card"
import { AuraShop } from "./aura/aura-shop"
import { EmberCard } from "./ember/ember-card"
import { EmberShop } from "./ember/ember-shop"
import { MetroCard } from "./metro/metro-card"
import { MetroShop } from "./metro/metro-shop"
import type { TemplateShopProps } from "./types"
import { VoltCard } from "./volt/volt-card"
import { VoltShop } from "./volt/volt-shop"

/**
 * Each template's client views (CLAUDE.md "Shop templates"): its shop
 * view for the previews (editor, picker, onboarding; `null` = Classic,
 * drawn by the existing look previews) and its product card (e.g. the
 * Offers page's sale preview). The public pages use `pages.tsx`.
 */
export const TEMPLATE_VIEWS: Record<TemplateId, { Shop: ComponentType<TemplateShopProps> | null; Card: ComponentType<ProductCardProps> }> = {
  classic: { Shop: null, Card: ProductCard },
  metro: { Shop: MetroShop, Card: MetroCard },
  aura: { Shop: AuraShop, Card: AuraCard },
  ember: { Shop: EmberShop, Card: EmberCard },
  volt: { Shop: VoltShop, Card: VoltCard },
}
