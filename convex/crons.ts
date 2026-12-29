import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

/** Recurring jobs (CLAUDE.md "Billing", "Protected shop changes", "Notifications", "Sales", "Discount codes", "Sales tracking", "Auth codes"). */
const crons = cronJobs();

// Trials and paid plans that ended move to Free.
crons.interval("expire ended plans", { hours: 1 }, internal.billingJobs.expireDue, {});

// Shop plan exceptions past their end date stop (safety net for the scheduled job).
crons.interval("expire plan exceptions", { hours: 1 }, internal.planExceptionJobs.sweep, {});

// Sales past their end stop showing (safety net for the scheduled job).
crons.interval("end finished sales", { hours: 1 }, internal.saleJobs.sweep, {});
crons.interval("end finished bundles", { hours: 1 }, internal.bundleJobs.sweep, {});

// Discount codes past their end stop working (safety net for the scheduled job).
crons.interval("end finished discount codes", { hours: 1 }, internal.discountCodeJobs.sweep, {});

// Old open payments expire; stale pending ones are re-checked with the provider.
crons.interval("reconcile pending payments", { hours: 24 }, internal.payments.core.reconcilePending, {});

// Old shop links stop redirecting (and become free); old verification codes go.
crons.interval("clean up change requests", { hours: 24 }, internal.changeRequestJobs.cleanup, {});

// Sellers whose trial / plan ends soon are warned; billing admins get a summary.
crons.interval("warn about ending plans", { hours: 24 }, internal.notificationJobs.endingSoon, {});

// On each shop's local 1st of the month, last month's report is announced. A fixed UTC
// hour (not a 24 h interval) maps every run to exactly one local date, DST days included.
crons.daily("announce monthly reports", { hourUTC: 6, minuteUTC: 0 }, internal.reportJobs.monthly, {});

// Trial reminder emails (7 days left, 2 days left, now on Free), at 09:00 Nairobi
// (EAT, UTC+3, no daylight saving). CLAUDE.md "Emails", convex/lib/trialEmails.ts.
crons.daily("send trial reminder emails", { hourUTC: 6, minuteUTC: 0 }, internal.trialEmailJobs.plan, {});

// Renewal reminders for paid plans (7, 3 and 1 days left): email + notification, at 09:00 Nairobi.
crons.daily("send renewal reminders", { hourUTC: 6, minuteUTC: 30 }, internal.renewalReminderJobs.run, {});

// Expired sign-up / password reset codes are deleted (CLAUDE.md "Auth codes").
crons.interval("clean up auth codes", { hours: 1 }, internal.authCodeJobs.cleanup, {});

// Old notifications are deleted (retention in convex/notifications/config.ts).
crons.interval("clean up notifications", { hours: 24 }, internal.notificationJobs.cleanup, {});

// Old team invites and activity past its retention are deleted (CLAUDE.md "Team accounts").
crons.interval("end support grants, expire offered shops", { hours: 1 }, internal.assistedJobs.sweep, {});

crons.interval("clean up team invites and activity", { hours: 24 }, internal.teamJobs.cleanup, {});

// Admin campaign emails: due scheduled campaigns start, a quiet sending chain restarts (CLAUDE.md "Campaign emails").
crons.interval("run campaign emails", { hours: 1 }, internal.campaignJobs.sweep, {});

export default crons;
