/**
 * Browser-side image compression (CLAUDE.md "Images"): longest side
 * ≤ 1200px, JPEG, quality stepped down until the file is ≤ ~300 KB. JPEG
 * (not WebP) so WhatsApp / Facebook link previews work everywhere;
 * transparent areas become white. With `keepTransparency` (photos that sit
 * on a coloured tile and are never link previews: hero cards), a picture
 * with transparent areas stays transparent (WebP, or PNG where the browser
 * can't write WebP).
 */

export const MAX_DIMENSION = 1200
export const TARGET_BYTES = 300_000
const QUALITIES = [0.85, 0.78, 0.7, 0.62, 0.55, 0.48]
const MIN_DIMENSION = 480

/** Scales (w, h) down to fit within `max` on its longest side; never up. */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  const longest = Math.max(width, height)
  if (longest <= max) return { width, height }
  const scale = max / longest
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

/** Whether any pixel is see-through (RGBA bytes). */
export function hasTransparency(pixels: Uint8ClampedArray): boolean {
  for (let i = 3; i < pixels.length; i += 4) if (pixels[i] < 250) return true
  return false
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number, type = "image/jpeg"): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("toBlob failed"))),
      type,
      quality,
    )
  })
}

export async function compressImage(
  file: Blob,
  { maxDimension = MAX_DIMENSION, targetBytes = TARGET_BYTES, keepTransparency = false } = {},
): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" })
  try {
    let { width, height } = fitWithin(bitmap.width, bitmap.height, maxDimension)
    let best: Blob | null = null
    // Lower quality first; if even the lowest is too big, shrink and retry.
    for (;;) {
      const canvas = document.createElement("canvas")
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext("2d")
      if (!ctx) throw new Error("Canvas unsupported")
      ctx.drawImage(bitmap, 0, 0, width, height)
      const transparent = keepTransparency && hasTransparency(ctx.getImageData(0, 0, width, height).data)
      if (!transparent) {
        // Paint white behind the picture (JPEG has no transparency).
        ctx.globalCompositeOperation = "destination-over"
        ctx.fillStyle = "#ffffff"
        ctx.fillRect(0, 0, width, height)
      }
      for (const quality of QUALITIES) {
        const blob = await canvasToBlob(canvas, quality, transparent ? "image/webp" : "image/jpeg")
        if (!best || blob.size < best.size) best = blob
        if (blob.size <= targetBytes) return blob
      }
      if (best && Math.max(width, height) <= MIN_DIMENSION) return best
      ;({ width, height } = fitWithin(width, height, Math.round(Math.max(width, height) * 0.8)))
    }
  } finally {
    bitmap.close()
  }
}
