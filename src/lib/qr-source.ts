import { QR_SOURCE } from "../../convex/lib/shopQr"

/** Request header set by `proxy.ts` when the address carries `?src=qr`. */
export const QR_SOURCE_HEADER = "x-qr-source"

/** True when the address' query string says the visit came from a scanned QR code. */
export function isQrVisit(search: string): boolean {
  return new URLSearchParams(search).get("src") === QR_SOURCE
}

/** The query a redirect must keep so an old printed code still counts: "?src=qr" or "". */
export function qrRedirectSuffix(headerValue: string | null | undefined): string {
  return headerValue === "1" ? `?src=${QR_SOURCE}` : ""
}
