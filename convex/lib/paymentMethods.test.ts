import { describe, expect, test } from "vitest";
import { channelsOf, methodAllowed, methodsFor } from "./paymentMethods";

describe("payment methods", () => {
  test("Kenya offers M-Pesa and Card, in that order", () => {
    expect(methodsFor("KE")).toEqual(["mpesa", "card"]);
    expect(methodAllowed("KE", "mpesa")).toBe(true);
    expect(methodAllowed("KE", "card")).toBe(true);
  });

  test("other countries, unknown codes and prototype keys offer nothing", () => {
    for (const code of ["CD", "FR", "", "ke", "constructor", "__proto__"]) {
      expect(methodsFor(code)).toEqual([]);
      expect(methodAllowed(code, "mpesa")).toBe(false);
    }
  });

  test("each method opens only its own channel; none = both", () => {
    expect(channelsOf("mpesa")).toEqual(["mobile_money"]);
    expect(channelsOf("card")).toEqual(["card"]);
    expect(channelsOf(undefined)).toEqual(["card", "mobile_money"]);
  });
});
