import QRCode from "qrcode"
import { qrErrorLevel, type QrDesign } from "../../../convex/lib/shopQr"

/**
 * The one drawing of a shop QR code (CLAUDE.md "Shop QR code"): the preview,
 * the SVG file and every PNG are made from the SVG string built here, so what
 * the seller sees is what they download. Pure: no DOM.
 */

/** Dark modules as rows of [x, length] per line. */
export function qrRows(text: string, design: Pick<QrDesign, "logo">): { size: number; rows: [number, number][][] } {
  const qr = QRCode.create(text, { errorCorrectionLevel: qrErrorLevel(design) })
  const size = qr.modules.size
  const data = qr.modules.data
  const rows: [number, number][][] = []
  for (let y = 0; y < size; y++) {
    const runs: [number, number][] = []
    let start = -1
    for (let x = 0; x <= size; x++) {
      const dark = x < size && data[y * size + x] === 1
      if (dark && start < 0) start = x
      if (!dark && start >= 0) {
        runs.push([start, x - start])
        start = -1
      }
    }
    rows.push(runs)
  }
  return { size, rows }
}

export type Sheet = "code" | "a4" | "a5" | "sticker"

/** Pixel sizes at 300 dpi for print: A4 2480×3508, A5 1748×2480, sticker 5 cm = 591. */
export const SHEET_SIZE: Record<Exclude<Sheet, "code">, { w: number; h: number }> = {
  a4: { w: 2480, h: 3508 },
  a5: { w: 1748, h: 2480 },
  sticker: { w: 591, h: 591 },
}

const QUIET = 4 // modules of empty border around the code, as the QR standard asks
const FONT = "Plus Jakarta Sans, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"

export function escapeXml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)
}

/** Font size that keeps `text` inside `width` (average glyph ≈ 0.58 em wide, bold). */
export function fitFont(text: string, width: number, max: number): number {
  return Math.max(10, Math.min(max, Math.floor(width / (Math.max(1, text.length) * 0.58))))
}

export type QrArtInput = {
  url: string
  design: QrDesign
  name: string
  /** Frame words in the shop's language, null for no frame. */
  frameText: string | null
  /** Short shop link printed on posters. */
  displayUrl: string
  /** The logo as a data: URL (an SVG used as an image can't load other files). */
  logoDataUrl: string | null
  sheet: Sheet
}

type Layout = {
  w: number
  h: number
  qr: number
  qrX: number
  qrY: number
  name: { y: number; size: number } | null
  frame: { y: number; size: number } | null
  link: { y: number; size: number } | null
}

export function layoutFor(input: Pick<QrArtInput, "sheet" | "design" | "frameText">): Layout {
  const { sheet, design, frameText } = input
  const name = design.showName
  const frame = frameText !== null
  if (sheet === "code") {
    const w = 1000
    const qr = 900
    const top = name ? 130 : 50
    const nameBlock = name ? { y: 100, size: 70 } : null
    const qrY = top
    let h = qrY + qr
    const frameBlock = frame ? { y: h + 70, size: 78 } : null
    if (frame) h += 130
    return { w, h: h + 50, qr, qrX: 50, qrY, name: nameBlock, frame: frameBlock, link: null }
  }
  const { w, h } = SHEET_SIZE[sheet]
  if (sheet === "sticker") {
    const qr = 420
    return {
      w,
      h,
      qr,
      qrX: (w - qr) / 2,
      qrY: name ? 90 : 60,
      name: name ? { y: 62, size: 38 } : null,
      frame: frame ? { y: h - 40, size: 38 } : null,
      link: null,
    }
  }
  // Posters: name on top, the code big in the middle, frame words under it, the link at the foot.
  const qr = Math.round(w * 0.74)
  const qrY = Math.round(h * 0.2)
  return {
    w,
    h,
    qr,
    qrX: Math.round((w - qr) / 2),
    qrY,
    name: name ? { y: Math.round(h * 0.13), size: Math.round(w * 0.075) } : null,
    frame: frame ? { y: qrY + qr + Math.round(h * 0.07), size: Math.round(w * 0.06) } : null,
    link: { y: h - Math.round(h * 0.06), size: Math.round(w * 0.032) },
  }
}

export function buildQrSvg(input: QrArtInput): { svg: string; width: number; height: number } {
  const { design } = input
  const { size, rows } = qrRows(input.url, design)
  const L = layoutFor(input)
  const unit = L.qr / (size + QUIET * 2)
  const ox = L.qrX + QUIET * unit
  const oy = L.qrY + QUIET * unit
  let path = ""
  rows.forEach((runs, y) => {
    for (const [x, len] of runs) {
      path += `M${(ox + x * unit).toFixed(2)} ${(oy + y * unit).toFixed(2)}h${(len * unit).toFixed(2)}v${unit.toFixed(2)}h-${(len * unit).toFixed(2)}z`
    }
  })
  const parts: string[] = []
  parts.push(`<rect width="${L.w}" height="${L.h}" fill="${design.bg}"/>`)
  const text = (t: string, y: number, sizeMax: number, weight: number) => {
    const s = fitFont(t, L.w * 0.86, sizeMax)
    return `<text x="${L.w / 2}" y="${y}" text-anchor="middle" font-family="${FONT}" font-size="${s}" font-weight="${weight}" fill="${design.fg}">${escapeXml(t)}</text>`
  }
  if (L.name) parts.push(text(input.name, L.name.y, L.name.size, 800))
  parts.push(`<path d="${path}" fill="${design.fg}" shape-rendering="crispEdges"/>`)
  if (design.logo && input.logoDataUrl) {
    const box = L.qr * 0.2
    const cx = L.qrX + L.qr / 2
    const cy = L.qrY + L.qr / 2
    const pad = box * 0.12
    parts.push(
      `<circle cx="${cx}" cy="${cy}" r="${box / 2 + pad}" fill="${design.bg}"/>`,
      `<clipPath id="logo-clip"><circle cx="${cx}" cy="${cy}" r="${box / 2}"/></clipPath>`,
      `<image href="${input.logoDataUrl}" x="${cx - box / 2}" y="${cy - box / 2}" width="${box}" height="${box}" preserveAspectRatio="xMidYMid slice" clip-path="url(#logo-clip)"/>`,
    )
  }
  if (L.frame && input.frameText) parts.push(text(input.frameText, L.frame.y, L.frame.size, 700))
  if (L.link) parts.push(text(input.displayUrl, L.link.y, L.link.size, 500))
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${L.w}" height="${L.h}" viewBox="0 0 ${L.w} ${L.h}">${parts.join("")}</svg>`
  return { svg, width: L.w, height: L.h }
}
