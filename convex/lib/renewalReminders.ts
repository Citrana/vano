import { daysLeft, isPaidPlan } from "./plans";
import type { SubscriptionState } from "./subscriptions";

/**
 * Renewal reminders (docs/payments.md): a paid plan that is still running
 * gets an email and a notification with 7, 3 and 1 days left. Pure rules,
 * used by the daily job (`renewalReminderJobs.run`). Trials have their own
 * emails (`trialEmails.ts`); nothing renews by itself, so the reminder
 * points to "Pay now".
 */

export const REMINDER_DAYS = [7, 3, 1] as const;
export type ReminderDays = (typeof REMINDER_DAYS)[number];

/** Reminders per UTC day, below Resend's free 100 and apart from trial emails (70). */
export const RENEWAL_EMAILS_PER_DAY = 30;

/** The reminder due now: the smallest step (1, 3 or 7) the days left have reached, or null. */
export function dueReminder(state: SubscriptionState, now: number): ReminderDays | null {
  if (state.status !== "active" || !isPaidPlan(state.plan)) return null;
  if (state.periodEnd === null || state.periodEnd <= now) return null;
  const left = daysLeft(state.periodEnd, now);
  return [...REMINDER_DAYS].reverse().find((step) => left <= step) ?? null;
}
