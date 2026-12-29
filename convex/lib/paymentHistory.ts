import { v } from "convex/values";
import type { PaymentStatus } from "../payments/types";

/**
 * How the payment history and the "payment in progress" banner read a payment
 * (docs/payments.md). Display only: nothing here writes or changes a payment,
 * so a payment the provider confirms later is still applied by `applyEvent`.
 */

/** A pending payment started longer ago than this is shown as expired. */
export const PENDING_WINDOW_MS = 60 * 60 * 1000;

export const HISTORY_FILTERS = ["all", "paid", "pending", "failed"] as const;
export type HistoryFilter = (typeof HISTORY_FILTERS)[number];
export const historyFilterValidator = v.union(
  v.literal("all"),
  v.literal("paid"),
  v.literal("pending"),
  v.literal("failed"),
);

type PaymentLike = { status: PaymentStatus; createdAt: number };

/** Started less than an hour ago and still waiting for a result. */
export function isInProgress(p: PaymentLike, now: number): boolean {
  return (p.status === "created" || p.status === "pending") && now - p.createdAt < PENDING_WINDOW_MS;
}

/** The status to show: a stale open payment reads "expired". */
export function displayStatus(p: PaymentLike, now: number): PaymentStatus {
  return (p.status === "created" || p.status === "pending") && !isInProgress(p, now) ? "expired" : p.status;
}

/** Whether a payment belongs under a filter pill (by its displayed status). */
export function matchesFilter(p: PaymentLike, filter: HistoryFilter, now: number): boolean {
  if (filter === "all") return true;
  const status = displayStatus(p, now);
  if (filter === "paid") return status === "succeeded";
  if (filter === "pending") return status === "created" || status === "pending";
  return status === "failed" || status === "cancelled" || status === "expired";
}
