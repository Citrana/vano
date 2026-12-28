// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

/**
 * Buyers see "M-Pesa" and "Card", never the payment provider behind them
 * (docs/payments.md section 16). No message text, in any language, names it.
 */
test("no message names the payment provider", () => {
  for (const language of ["en", "fr"]) {
    const text = readFileSync(join(__dirname, "../../messages", `${language}.json`), "utf8");
    expect(text, `${language}.json`).not.toMatch(/paystack/i);
  }
});
