"use client"

import { useTranslations } from "next-intl"

/** Sections added with shop templates: their labels are English-first (`ShopTemplates.sectionLabels`). */
const TEMPLATE_SECTION_KEYS = ["templates", "slides", "heroCards", "highlights", "spotlight", "promoBanners"] as const
type TemplateSectionKey = (typeof TEMPLATE_SECTION_KEYS)[number]
const isTemplateSection = (key: string): key is TemplateSectionKey => (TEMPLATE_SECTION_KEYS as readonly string[]).includes(key)

/**
 * A section's tab label and hint (`LookEditor.sections.<key>` /
 * `<key>Hint`; template sections from `ShopTemplates.sectionLabels`).
 */
export function useSectionLabels() {
  const t = useTranslations("LookEditor.sections")
  const tt = useTranslations("ShopTemplates.sectionLabels")
  return {
    label: (key: string) => (isTemplateSection(key) ? tt(key) : t(key as "looks")),
    hint: (key: string) => (isTemplateSection(key) ? tt(`${key}Hint`) : t(`${key}Hint` as "looksHint")),
  }
}
