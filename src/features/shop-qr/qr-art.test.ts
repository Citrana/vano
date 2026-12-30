import { describe, expect, test } from "vitest"
import { DEFAULT_QR } from "../../../convex/lib/shopQr"
import { buildQrSvg, escapeXml, fitFont, layoutFor, qrRows, SHEET_SIZE } from "./qr-art"

const base = {
  url: "https://shopvano.com/chez-amani?src=qr",
  design: DEFAULT_QR,
  name: "Chez <Amani> & Co",
  frameText: "Scan to shop",
  displayUrl: "shopvano.com/chez-amani",
  logoDataUrl: null,
}

describe("qr art", () => {
  test("the matrix is square and the link needs a bigger version with high error correction", () => {
    const m = qrRows(base.url, { logo: false })
    expect(m.rows).toHaveLength(m.size)
    const h = qrRows(base.url, { logo: true })
    expect(h.size).toBeGreaterThan(m.size)
  })

  test("escapes the shop name", () => {
    expect(escapeXml(`<a href="x">&'`)).toBe("&lt;a href=&quot;x&quot;&gt;&amp;&#39;")
    const { svg } = buildQrSvg({ ...base, sheet: "code" })
    expect(svg).toContain("Chez &lt;Amani&gt; &amp; Co")
    expect(svg).not.toContain("<Amani>")
  })

  test("sheets have print sizes at 300 dpi", () => {
    expect(SHEET_SIZE.a4).toEqual({ w: 2480, h: 3508 })
    expect(SHEET_SIZE.a5).toEqual({ w: 1748, h: 2480 })
    expect(SHEET_SIZE.sticker).toEqual({ w: 591, h: 591 })
    const { width, height } = buildQrSvg({ ...base, sheet: "a4" })
    expect([width, height]).toEqual([2480, 3508])
  })

  test("no name, no frame, no link on the basic sheet", () => {
    const { svg } = buildQrSvg({ ...base, design: { ...DEFAULT_QR, showName: false }, frameText: null, sheet: "code" })
    expect(svg).not.toContain("<text")
    expect(layoutFor({ sheet: "code", design: DEFAULT_QR, frameText: null }).frame).toBeNull()
  })

  test("the code stays inside every sheet", () => {
    for (const sheet of ["code", "a4", "a5", "sticker"] as const) {
      const l = layoutFor({ sheet, design: DEFAULT_QR, frameText: "x" })
      expect(l.qrX).toBeGreaterThanOrEqual(0)
      expect(l.qrX + l.qr).toBeLessThanOrEqual(l.w)
      expect(l.qrY + l.qr).toBeLessThanOrEqual(l.h)
    }
  })

  test("the logo is drawn only when given and asked for", () => {
    const withLogo = buildQrSvg({ ...base, design: { ...DEFAULT_QR, logo: true }, logoDataUrl: "data:image/png;base64,AAAA", sheet: "code" })
    expect(withLogo.svg).toContain("<image")
    expect(buildQrSvg({ ...base, design: { ...DEFAULT_QR, logo: true }, sheet: "code" }).svg).not.toContain("<image")
  })

  test("long names shrink to fit", () => {
    expect(fitFont("a".repeat(60), 800, 70)).toBeLessThan(70)
    expect(fitFont("Amani", 800, 70)).toBe(70)
  })
})
