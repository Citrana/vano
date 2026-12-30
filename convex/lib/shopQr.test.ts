import { describe, expect, test } from "vitest";
import {
  DEFAULT_QR,
  cleanQr,
  fixQrColors,
  freeQr,
  qrErrorLevel,
  qrFrameText,
  qrProblem,
  usesPaidParts,
} from "./shopQr";

describe("qrProblem", () => {
  test("dark on light scans", () => {
    expect(qrProblem({ fg: "#000000", bg: "#ffffff" })).toBeNull();
    expect(qrProblem({ fg: "#1a1a2e", bg: "#fff7ed" })).toBeNull();
  });
  test("low contrast is refused", () => {
    expect(qrProblem({ fg: "#777777", bg: "#888888" })).toBe("QR_LOW_CONTRAST");
    expect(qrProblem({ fg: "#cccccc", bg: "#ffffff" })).toBe("QR_LOW_CONTRAST");
  });
  test("light on dark (inverted) is refused even with high contrast", () => {
    expect(qrProblem({ fg: "#ffffff", bg: "#000000" })).toBe("QR_LOW_CONTRAST");
  });
  test("invalid hex", () => {
    expect(qrProblem({ fg: "red", bg: "#ffffff" })).toBe("QR_COLOR_INVALID");
    expect(qrProblem({ fg: "#000", bg: "" })).toBe("QR_COLOR_INVALID");
  });
});

describe("design helpers", () => {
  test("cleanQr normalises hex and falls back to defaults", () => {
    expect(cleanQr({ ...DEFAULT_QR, fg: "#ABC", bg: "nope" })).toMatchObject({ fg: "#aabbcc", bg: "#ffffff" });
  });
  test("freeQr keeps only the name choice", () => {
    const saved = { ...DEFAULT_QR, fg: "#112233" as const, frame: "scan" as const, logo: true, showName: false };
    expect(freeQr(saved)).toEqual({ ...DEFAULT_QR, showName: false });
    expect(usesPaidParts(freeQr(saved))).toBe(false);
    expect(usesPaidParts(saved)).toBe(true);
  });
  test("high error correction only with a logo", () => {
    expect(qrErrorLevel({ logo: true })).toBe("H");
    expect(qrErrorLevel({ logo: false })).toBe("M");
  });
  test("frame words follow the shop language", () => {
    expect(qrFrameText("none", "en")).toBeNull();
    expect(qrFrameText("scan", "en")).toBe("Scan to shop");
    expect(qrFrameText("whatsapp", "fr")).toBe("Commandez sur WhatsApp");
  });
  test("fixQrColors always gives a scannable pair", () => {
    for (const pair of [
      { fg: "#cccccc", bg: "#ffffff" },
      { fg: "#ffffff", bg: "#000000" },
      { fg: "bad", bg: "#ffffff" },
    ]) {
      expect(qrProblem(fixQrColors(pair))).toBeNull();
    }
  });
});
