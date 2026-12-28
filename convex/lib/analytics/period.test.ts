import { describe, expect, test } from "vitest";
import { clampToHistory, comparisonFor, periodProblem, previousRange, rangeDays } from "./period";
import { customerMix, fillDays, fillMonths, fillWeeks, marginPercent, type AnalyticsRecord } from "./build";

describe("period rules", () => {
  test("problems", () => {
    expect(periodProblem({ from: "2026-11-01", to: "2026-11-30" })).toBeNull();
    expect(periodProblem({ from: "2026-13-01", to: "2026-13-02" })).toBe("invalid");
    expect(periodProblem({ from: "2026-02-30", to: "2026-03-02" })).toBe("invalid");
    expect(periodProblem({ from: "2026-11-02", to: "2026-11-01" })).toBe("order");
    expect(periodProblem({ from: "2025-11-18", to: "2026-11-19" })).toBe("tooLong");
    expect(periodProblem({ from: "2025-11-19", to: "2026-11-19" })).toBeNull();
    expect(rangeDays({ from: "2026-02-01", to: "2026-02-28" })).toBe(28);
  });

  test("month: whole → the whole month before; to date → the same stretch of it", () => {
    expect(previousRange({ from: "2026-11-01", to: "2026-11-30" }, "month")).toEqual({ from: "2026-10-01", to: "2026-10-31" });
    expect(previousRange({ from: "2026-03-01", to: "2026-03-31" }, "month")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(previousRange({ from: "2026-02-01", to: "2026-02-28" }, "month")).toEqual({ from: "2026-01-01", to: "2026-01-31" });
    expect(previousRange({ from: "2026-12-01", to: "2026-12-25" }, "month")).toEqual({ from: "2026-11-01", to: "2026-11-25" });
    expect(previousRange({ from: "2026-03-01", to: "2026-03-30" }, "month")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(previousRange({ from: "2026-01-01", to: "2026-01-10" }, "month")).toEqual({ from: "2025-12-01", to: "2025-12-10" });
  });

  test("week and day: the same stretch before; custom: the days right before", () => {
    expect(previousRange({ from: "2026-12-21", to: "2026-12-25" }, "week")).toEqual({ from: "2026-12-14", to: "2026-12-18" });
    expect(previousRange({ from: "2026-12-21", to: "2026-12-27" }, "week")).toEqual({ from: "2026-12-14", to: "2026-12-20" });
    expect(previousRange({ from: "2026-12-25", to: "2026-12-25" }, "day")).toEqual({ from: "2026-12-24", to: "2026-12-24" });
    expect(previousRange({ from: "2026-11-08", to: "2026-11-14" })).toEqual({ from: "2026-11-01", to: "2026-11-07" });
    expect(previousRange({ from: "2026-03-01", to: "2026-03-10" }, "custom")).toEqual({ from: "2026-02-19", to: "2026-02-28" });
    // A month that doesn't start on the 1st falls back to the days before.
    expect(previousRange({ from: "2026-11-05", to: "2026-11-30" }, "month")).toEqual({ from: "2026-10-10", to: "2026-11-04" });
  });

  test("history window: clamped, hidden, and no comparison before it", () => {
    const cutoff = "2026-10-01";
    expect(clampToHistory({ from: "2026-10-05", to: "2026-11-30" }, cutoff)).toEqual({ range: { from: "2026-10-05", to: "2026-11-30" }, hiddenOlder: false });
    expect(clampToHistory({ from: "2026-09-01", to: "2026-11-30" }, cutoff)).toEqual({ range: { from: cutoff, to: "2026-11-30" }, hiddenOlder: true });
    expect(clampToHistory({ from: "2026-08-01", to: "2026-09-30" }, cutoff)).toEqual({ range: null, hiddenOlder: true });
    expect(clampToHistory({ from: "2020-01-01", to: "2026-09-30" }, null)).toEqual({ range: { from: "2020-01-01", to: "2026-09-30" }, hiddenOlder: false });
    expect(comparisonFor({ from: "2026-11-01", to: "2026-11-30" }, cutoff, "month")).toEqual({ from: "2026-10-01", to: "2026-10-31" });
    expect(comparisonFor({ from: "2026-10-01", to: "2026-10-31" }, cutoff, "month")).toBeNull();
    expect(comparisonFor({ from: "2026-10-01", to: "2026-10-31" }, null, "month")).not.toBeNull();
  });
});

const rec = (over: Partial<AnalyticsRecord>): AnalyticsRecord => ({
  status: "recorded",
  productId: "p",
  productName: "Sac",
  category: "clothes",
  source: "whatsapp",
  day: "2026-11-05",
  soldAt: 1,
  quantity: 1,
  total: 100,
  discount: 0,
  ...over,
});

describe("analytics builders", () => {
  test("bars are filled for every day, week and month of the range", () => {
    const days = fillDays([{ key: "2026-11-02", revenue: 5, sales: 1, items: 1 }], { from: "2026-11-01", to: "2026-11-03" });
    expect(days.map((d) => [d.key, d.revenue])).toEqual([["2026-11-01", 0], ["2026-11-02", 5], ["2026-11-03", 0]]);
    expect(fillWeeks([], { from: "2026-11-01", to: "2026-11-10" }).map((w) => w.key)).toEqual(["2026-10-26", "2026-11-02", "2026-11-09"]);
    expect(fillMonths([], { from: "2026-11-15", to: "2027-01-02" }).map((m) => m.key)).toEqual(["2026-11", "2026-12", "2027-01"]);
  });

  test("margin is the profit over the revenue that has a cost", () => {
    expect(marginPercent(4000, 10_000)).toBe(40);
    expect(marginPercent(0, 0)).toBeNull();
  });

  test("new vs returning counts each customer once; reversed and fully returned sales never count", () => {
    const n = { customerPhone: "+243812345678" };
    const mix = customerMix(
      [
        rec({ ...n }),
        rec({ ...n }),
        rec({ customerName: "Joel" }),
        rec({ customerName: "Joel" }),
        rec({ customerName: "Ana", status: "reversed" }),
        rec({ customerName: "Bo", refundedQuantity: 1 }),
        rec({}),
      ],
      [rec({ customerPhone: "+243812345678", day: "2026-10-01" }), rec({ customerName: "Ana", day: "2026-10-01", status: "reversed" })],
    );
    expect(mix).toEqual({ new: 1, returning: 1, anonymous: 1 });
  });
});
