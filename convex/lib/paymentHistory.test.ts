import { describe, expect, test } from "vitest";
import { PENDING_WINDOW_MS, displayStatus, isInProgress, matchesFilter } from "./paymentHistory";

const now = 10 * PENDING_WINDOW_MS;
const at = (minutesAgo: number, status: "created" | "pending" | "succeeded" | "failed" | "cancelled" | "expired") => ({
  status,
  createdAt: now - minutesAgo * 60_000,
});

describe("payment history rules", () => {
  test("a pending payment is in progress for under an hour", () => {
    expect(isInProgress(at(59, "pending"), now)).toBe(true);
    expect(isInProgress(at(61, "pending"), now)).toBe(false);
    expect(isInProgress(at(1, "created"), now)).toBe(true);
    expect(isInProgress(at(1, "succeeded"), now)).toBe(false);
  });

  test("a stale open payment is displayed as expired, final ones are untouched", () => {
    expect(displayStatus(at(61, "pending"), now)).toBe("expired");
    expect(displayStatus(at(61, "created"), now)).toBe("expired");
    expect(displayStatus(at(59, "pending"), now)).toBe("pending");
    expect(displayStatus(at(600, "succeeded"), now)).toBe("succeeded");
    expect(displayStatus(at(600, "failed"), now)).toBe("failed");
  });

  test("filters follow the displayed status", () => {
    expect(matchesFilter(at(5, "succeeded"), "paid", now)).toBe(true);
    expect(matchesFilter(at(5, "pending"), "pending", now)).toBe(true);
    expect(matchesFilter(at(90, "pending"), "pending", now)).toBe(false);
    expect(matchesFilter(at(90, "pending"), "failed", now)).toBe(true);
    for (const s of ["failed", "cancelled", "expired"] as const) expect(matchesFilter(at(5, s), "failed", now)).toBe(true);
    expect(matchesFilter(at(5, "succeeded"), "failed", now)).toBe(false);
    expect(matchesFilter(at(5, "failed"), "all", now)).toBe(true);
  });
});
