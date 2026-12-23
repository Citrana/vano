import { describe, expect, test } from "vitest";
import { DEFAULT_SUPPORT_EMAIL, parseSupportEmail, supportMailto } from "./support";

describe("support contact", () => {
  test("default address", () => {
    expect(DEFAULT_SUPPORT_EMAIL).toBe("support@shopvano.com");
  });
  test("uses a valid configured address, trimmed", () => {
    expect(parseSupportEmail(" help@example.com ")).toBe("help@example.com");
  });
  test("unset, empty or invalid falls back to the default", () => {
    for (const raw of [undefined, "", "  ", "not an email@"]) expect(parseSupportEmail(raw)).toBe(DEFAULT_SUPPORT_EMAIL);
  });
  test("mailto encodes the subject", () => {
    expect(supportMailto("a@b.co", "Aide & questions: é")).toBe("mailto:a@b.co?subject=Aide%20%26%20questions%3A%20%C3%A9");
  });
  test("mailto without subject", () => {
    expect(supportMailto("a@b.co", " ")).toBe("mailto:a@b.co");
  });
});
