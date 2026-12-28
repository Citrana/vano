import { describe, expect, test } from "vitest";
import { customerSchema } from "./schemas";

const schema = customerSchema((k) => k, { country: "CD" });

describe("customerSchema", () => {
  test("accepts a name, a phone or both", () => {
    expect(schema.safeParse({ name: "Neema", phone: "" }).success).toBe(true);
    expect(schema.safeParse({ name: "", phone: "0812345678" }).success).toBe(
      true,
    );
  });
  test("needs a name or a phone, and a valid phone", () => {
    expect(schema.safeParse({ name: " ", phone: "" }).success).toBe(false);
    expect(schema.safeParse({ name: "N", phone: "12" }).success).toBe(false);
    expect(schema.safeParse({ name: "x".repeat(61), phone: "" }).success).toBe(
      false,
    );
  });
});
