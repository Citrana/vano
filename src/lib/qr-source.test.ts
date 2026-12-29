import { describe, expect, test } from "vitest"
import { isQrVisit, qrRedirectSuffix } from "./qr-source"

describe("qr source", () => {
  test("recognises ?src=qr only", () => {
    expect(isQrVisit("?src=qr")).toBe(true)
    expect(isQrVisit("?a=1&src=qr")).toBe(true)
    expect(isQrVisit("?src=other")).toBe(false)
    expect(isQrVisit("")).toBe(false)
  })
  test("redirect suffix keeps the tag", () => {
    expect(qrRedirectSuffix("1")).toBe("?src=qr")
    expect(qrRedirectSuffix(null)).toBe("")
    expect(qrRedirectSuffix(undefined)).toBe("")
  })
})
