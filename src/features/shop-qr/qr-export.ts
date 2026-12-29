import { downloadText } from "@/features/analytics/csv"
import { deliver } from "@/lib/deliver-image"

/** A stored picture as a data: URL, so it can live inside an SVG (storage allows fetch from the app, see CSP). */
export async function toDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url)
    if (!res.ok) return null
    const blob = await res.blob()
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader()
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null)
      reader.onerror = () => resolve(null)
      reader.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

/** Draws the SVG at its own size into a PNG. */
export async function svgToPng(svg: string, width: number, height: number): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }))
  try {
    const img = new Image()
    img.decoding = "async"
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error("image"))
      img.src = url
    })
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext("2d")
    if (!ctx) throw new Error("canvas")
    ctx.drawImage(img, 0, 0, width, height)
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("png"))), "image/png"),
    )
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function downloadPng(svg: string, width: number, height: number, name: string) {
  await deliver(await svgToPng(svg, width, height), name)
}

export function downloadSvg(svg: string, name: string) {
  downloadText(svg, name, "image/svg+xml;charset=utf-8")
}
