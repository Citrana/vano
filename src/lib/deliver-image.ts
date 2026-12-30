/**
 * Hands a finished image to the person: phones open the share sheet
 * (WhatsApp, Instagram…), computers download it. Shared by the event banner
 * and the shop QR code.
 */
export async function deliver(blob: Blob, name: string) {
  const file = new File([blob], name, { type: "image/png" })
  // Phones: straight to the share sheet (WhatsApp, Instagram…). Computers: a download.
  const touch = window.matchMedia("(pointer: coarse)").matches
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return
    }
  }
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = name
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
