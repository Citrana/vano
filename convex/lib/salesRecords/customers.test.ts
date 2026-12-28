import { describe, expect, test } from "vitest";
import { buildCustomers } from "./customers";

const sale = (o: Record<string, unknown>) => ({
  status: "recorded" as const,
  quantity: 1,
  total: 100,
  productName: "Sac",
  soldAt: 1,
  ...o,
});

describe("buildCustomers", () => {
  test("groups by linked customer first, then phone, then name", () => {
    const list = buildCustomers([
      sale({ customerId: "c1", customerName: "Neema", customerPhone: "+1", soldAt: 1 }),
      sale({ customerId: "c1", customerName: "Neema", customerPhone: "+1", soldAt: 2 }),
      sale({ customerPhone: "+2", soldAt: 3 }),
      sale({ customerName: "Zoe", soldAt: 4 }),
      sale({ customerName: "zoe", soldAt: 5 }),
      sale({ soldAt: 6 }),
    ]);
    expect(list.map((c) => [c.customerId, c.orders])).toEqual([
      [null, 2],
      [null, 1],
      ["c1", 2],
    ]);
  });
});
