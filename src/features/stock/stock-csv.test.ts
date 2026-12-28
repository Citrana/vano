import { describe, expect, test } from "vitest"
import { stockCsv, type StockCsvRow } from "./stock-csv"

const labels = {
  headers: { product: "Product", code: "Code", category: "Category", status: "Status", left: "Left", leftOf: "Left of", sold: "Sold", lastSold: "Last sold", value: "Value" },
  category: (k: string) => `cat:${k}`,
  status: (k: string) => `st:${k}`,
  day: () => "2026-11-19",
  amount: (m: number) => (m / 100).toFixed(2),
}
const row: StockCsvRow = { name: "Sandales, rouges", code: "SHO-001", category: "shoes", status: "available", left: 4, leftOf: 10, sold: 6, lastSoldAt: 1, price: 2500 }

describe("stock CSV", () => {
  test("one line per product, quoting commas", () => {
    const csv = stockCsv([row], labels, false)
    expect(csv).toContain("Product,Code,Category,Status,Left,Left of,Sold,Last sold\r\n")
    expect(csv).toContain('"Sandales, rouges",SHO-001,cat:shoes,st:available,4,10,6,2026-11-19\r\n')
  })

  test("the value column exists only when the viewer sees it", () => {
    expect(stockCsv([row], labels, false)).not.toContain("Value")
    const withValue = stockCsv([row, { ...row, left: null, leftOf: null, lastSoldAt: null }], labels, true)
    expect(withValue).toContain(",Value\r\n")
    expect(withValue).toContain("2026-11-19,100.00\r\n")
    expect(withValue.endsWith("st:available,,,6,,\r\n")).toBe(true)
  })
})
