"use client"

import { useTranslations } from "next-intl"
import { useMemo } from "react"
import smartSpeaker from "@/assets/images/photos/templates/aura/smart-speaker.webp"
import headphonesModel from "@/assets/images/photos/templates/aura/headphones-model.webp"
import tableLamp from "@/assets/images/photos/templates/aura/table-lamp.webp"
import slipDress from "@/assets/images/photos/products/demo/slip-dress.webp"
import type { HeroExamples } from "./example-hero"

/** The example hero content (`withExampleHero`): sample photos with titles that read as places to fill. */
export function useHeroExamples(): HeroExamples {
  const t = useTranslations("ShopTemplates.examples")
  return useMemo(() => {
    const target = { kind: "all" as const }
    const small = { badge: null, buttonLabel: null, target }
    return {
      cards: [
        { slot: "large", image: headphonesModel.src, title: t("mainCard"), badge: t("badge"), buttonLabel: null, target },
        { ...small, slot: "top", image: smartSpeaker.src, title: t("secondCard") },
        { ...small, slot: "bottom", image: tableLamp.src, title: t("thirdCard") },
      ],
      slide: { image: slipDress.src, focusX: 50, focusY: 30, tag: null, title: t("slideTitle"), subtitle: null, button: { target, label: null } },
    }
  }, [t])
}
