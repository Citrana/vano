import { v } from "convex/values";
import { contrast, luminance, normalizeHex, nudgeToContrast, type Hex } from "./looks/color";

/**
 * The shop QR code's saved design (CLAUDE.md "Shop QR code"). Pure rules
 * shared by the server (`shopQr.ts`) and the editor. Plan: every plan gets
 * the basic code (default colours, shop name, PNG); colours, frames, the logo
 * and SVG / poster need the `qrShareImages` feature.
 */

export const QR_FRAMES = ["none", "scan", "whatsapp"] as const;
export type QrFrame = (typeof QR_FRAMES)[number];

export const qrFrameValidator = v.union(v.literal("none"), v.literal("scan"), v.literal("whatsapp"));

export const qrDesignValidator = v.object({
  fg: v.string(),
  bg: v.string(),
  frame: qrFrameValidator,
  showName: v.boolean(),
  logo: v.boolean(),
});

export type QrDesign = { fg: Hex; bg: Hex; frame: QrFrame; showName: boolean; logo: boolean };

/** Dark on light: what every scanner reads best. */
export const DEFAULT_QR: QrDesign = { fg: "#000000", bg: "#ffffff", frame: "none", showName: true, logo: false };

/** Scanners need clear separation; 4:1 is a safe floor for printed and on-screen codes. */
export const QR_MIN_CONTRAST = 4;

/** The source tag carried by the QR link, counted as "Visits from QR". */
export const QR_SOURCE = "qr";

export type QrProblem = "QR_COLOR_INVALID" | "QR_LOW_CONTRAST";

/** Colours that scan: valid hex, enough contrast, and the code darker than its background. */
export function qrProblem(design: { fg: string; bg: string }): QrProblem | null {
  const fg = normalizeHex(design.fg);
  const bg = normalizeHex(design.bg);
  if (!fg || !bg) return "QR_COLOR_INVALID";
  if (contrast(fg, bg) < QR_MIN_CONTRAST) return "QR_LOW_CONTRAST";
  // Light-on-dark (inverted) codes fail on many scanners.
  if (luminance(fg) > luminance(bg)) return "QR_LOW_CONTRAST";
  return null;
}

/** Cleans a stored / typed design: lower-case hex, defaults for anything invalid. */
export function cleanQr(input: { fg: string; bg: string; frame: QrFrame; showName: boolean; logo: boolean }): QrDesign {
  return {
    fg: normalizeHex(input.fg) ?? DEFAULT_QR.fg,
    bg: normalizeHex(input.bg) ?? DEFAULT_QR.bg,
    frame: input.frame,
    showName: input.showName,
    logo: input.logo,
  };
}

/** What a plan without the feature shows: default colours, no frame, no logo; the name choice stays. */
export function freeQr(saved: QrDesign): QrDesign {
  return { ...DEFAULT_QR, showName: saved.showName };
}

/** Whether a design uses anything beyond the basic code. */
export function usesPaidParts(design: QrDesign): boolean {
  return (
    design.fg !== DEFAULT_QR.fg || design.bg !== DEFAULT_QR.bg || design.frame !== "none" || design.logo
  );
}

/** The error-correction level: high when a logo covers the middle, else medium. */
export function qrErrorLevel(design: Pick<QrDesign, "logo">): "H" | "M" {
  return design.logo ? "H" : "M";
}

/** The words on a frame, in the shop's language (printed codes are for the shop's customers). */
export const QR_FRAME_TEXT: Record<"en" | "fr", Record<Exclude<QrFrame, "none">, string>> = {
  en: { scan: "Scan to shop", whatsapp: "Order on WhatsApp" },
  fr: { scan: "Scannez pour acheter", whatsapp: "Commandez sur WhatsApp" },
};

export function qrFrameText(frame: QrFrame, language: "en" | "fr"): string | null {
  return frame === "none" ? null : QR_FRAME_TEXT[language][frame];
}

/** One-tap fix for a code that may not scan: darken the code, or fall back to the default colours. */
export function fixQrColors(design: { fg: string; bg: string }): { fg: Hex; bg: Hex } {
  const fg = normalizeHex(design.fg);
  const bg = normalizeHex(design.bg);
  if (fg && bg) {
    const nudged = nudgeToContrast(fg, bg, QR_MIN_CONTRAST + 0.5);
    if (nudged && qrProblem({ fg: nudged, bg }) === null) return { fg: nudged, bg };
  }
  return { fg: DEFAULT_QR.fg, bg: DEFAULT_QR.bg };
}
