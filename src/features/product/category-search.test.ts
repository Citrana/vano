import { describe, expect, it } from "vitest"
import { CATEGORY_KEYS, type Category } from "../../../convex/lib/catalog"
import { filterCategoryGroups, foldText } from "./category-search"

const labels: Partial<Record<Category, string>> = { beauty: "Beauté et cosmétiques", shoes: "Chaussures", skincare: "Soins de la peau", other: "Autre" }
const labelOf = (key: Category) => labels[key] ?? key
const groupOf = (key: string) => ({ fashion: "Mode", electronics: "Électronique", beauty: "Beauté", home: "Maison", others: "Autres" })[key] ?? key

describe("filterCategoryGroups", () => {
  it("shows everything, grouped in the central order, when nothing is typed", () => {
    const groups = filterCategoryGroups("", labelOf, groupOf)
    expect(groups.map((g) => g.key)).toEqual(["fashion", "electronics", "beauty", "home", "others"])
    expect(groups.flatMap((g) => g.categories.map((c) => c.key))).toEqual([...CATEGORY_KEYS])
  })

  it("ignores accents and case, and drops empty groups", () => {
    const groups = filterCategoryGroups("BEAUTE", labelOf, groupOf)
    expect(groups.map((g) => g.key)).toEqual(["beauty"])
    expect(groups[0].categories.length).toBeGreaterThan(1) // the group's name matches too
  })

  it("needs every typed word", () => {
    const keys = (q: string) => filterCategoryGroups(q, labelOf, groupOf).flatMap((g) => g.categories.map((c) => c.key))
    expect(keys("soins peau")).toEqual(["skincare"])
    expect(keys("zzz")).toEqual([])
  })

  it("folds text", () => {
    expect(foldText("  Électronique ")).toBe("electronique")
  })
})
