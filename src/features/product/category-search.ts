import { CATEGORY_GROUPS, type Category, type CategoryGroupKey } from "../../../convex/lib/catalog"

/** Lower case without accents, so "beaute" finds "Beauté". */
export function foldText(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim()
}

export type CategoryOptionGroup = { key: CategoryGroupKey; label: string; categories: { key: Category; label: string }[] }

/**
 * The picker's groups, filtered by what was typed: a category stays when its
 * name (or its group's name) contains every typed word. Empty groups drop out;
 * the central order is kept. Pure.
 */
export function filterCategoryGroups(
  query: string,
  labelOf: (key: Category) => string,
  groupLabelOf: (key: CategoryGroupKey) => string,
): CategoryOptionGroup[] {
  const words = foldText(query).split(/\s+/).filter(Boolean)
  return CATEGORY_GROUPS.map((group) => {
    const groupLabel = groupLabelOf(group.key)
    const groupText = foldText(groupLabel)
    const categories = group.categories
      .map((key) => ({ key, label: labelOf(key) }))
      .filter(({ label }) => {
        const text = `${foldText(label)} ${groupText}`
        return words.every((w) => text.includes(w))
      })
    return { key: group.key, label: groupLabel, categories }
  }).filter((group) => group.categories.length > 0)
}
