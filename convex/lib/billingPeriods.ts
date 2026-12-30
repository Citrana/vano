import { v, type Infer } from "convex/values";
import { PERIOD_DAYS } from "./plans";

/**
 * Billing periods (CLAUDE.md "Billing"): how many months a seller pays for
 * at once, and the percent discount the super admin gives each. The ONLY
 * place for these rules; the server computes every amount, discount and
 * number of days from the stored settings, the browser sends only the months.
 * Time uses the plan day logic: 30 days a month, 12 months = 365 days.
 */

export const BILLING_PERIODS = [1, 3, 6, 12] as const;
export type BillingPeriod = (typeof BILLING_PERIODS)[number];

export const periodValidator = v.union(v.literal(1), v.literal(3), v.literal(6), v.literal(12));

export const periodSettingValidator = v.object({
  months: periodValidator,
  discountPercent: v.number(),
  enabled: v.boolean(),
});
export type PeriodSetting = Infer<typeof periodSettingValidator>;

export const MAX_DISCOUNT_PERCENT = 90;

/** 1 month is always on at 0 %; the longer ones start off, so nothing changes until an admin sets them. */
export const DEFAULT_PERIODS: PeriodSetting[] = [
  { months: 1, discountPercent: 0, enabled: true },
  { months: 3, discountPercent: 0, enabled: false },
  { months: 6, discountPercent: 0, enabled: false },
  { months: 12, discountPercent: 0, enabled: false },
];

export function isPeriod(months: number): months is BillingPeriod {
  return (BILLING_PERIODS as readonly number[]).includes(months);
}

/** Days a period adds: 30 per month, 12 months = 365. */
export function periodDays(months: BillingPeriod): number {
  return months === 12 ? 365 : months * PERIOD_DAYS;
}

/** Null when the whole table is valid. */
export function periodsProblem(periods: readonly PeriodSetting[]): string | null {
  if (periods.length !== BILLING_PERIODS.length) return "periods";
  for (const months of BILLING_PERIODS) {
    const rows = periods.filter((p) => p.months === months);
    if (rows.length !== 1) return "periods";
    const p = rows[0];
    if (!Number.isInteger(p.discountPercent) || p.discountPercent < 0 || p.discountPercent > MAX_DISCOUNT_PERCENT) {
      return `discount:${months}`;
    }
    if (months === 1 && (p.discountPercent !== 0 || !p.enabled)) return "discount:1";
  }
  return null;
}

/** The stored table, or the defaults for a config saved before periods existed. */
export function periodsOf(stored: readonly PeriodSetting[] | undefined): PeriodSetting[] {
  return stored && periodsProblem(stored) === null ? [...stored] : DEFAULT_PERIODS;
}

/** The setting of one period, only while it is on. */
export function enabledPeriod(periods: readonly PeriodSetting[], months: number): PeriodSetting | null {
  return periods.find((p) => p.months === months && p.enabled) ?? null;
}

export type PeriodTerms = {
  months: BillingPeriod;
  days: number;
  /** Months × the monthly price. */
  listMinor: number;
  discountPercent: number;
  /** What is paid for the period, whole currency units (100 minor). */
  totalMinor: number;
  /** `totalMinor` ÷ months, whole units. */
  monthlyEquivalentMinor: number;
  savedMinor: number;
};

const whole = (minor: number) => Math.round(minor / 100) * 100;

export function periodTerms(monthlyMinor: number, setting: Pick<PeriodSetting, "months" | "discountPercent">): PeriodTerms {
  const listMinor = monthlyMinor * setting.months;
  const discounted = whole((listMinor * (100 - setting.discountPercent)) / 100);
  const totalMinor = setting.discountPercent === 0 ? listMinor : Math.min(listMinor, Math.max(100, discounted));
  return {
    months: setting.months,
    days: periodDays(setting.months),
    listMinor,
    discountPercent: setting.discountPercent,
    totalMinor,
    monthlyEquivalentMinor: whole(totalMinor / setting.months),
    savedMinor: listMinor - totalMinor,
  };
}

/** The longest period that is on (the "Best value" hint); null when only 1 month is on. */
export function bestValueMonths(periods: readonly PeriodSetting[]): BillingPeriod | null {
  const on = periods.filter((p) => p.enabled && p.months > 1 && p.discountPercent > 0);
  return on.length === 0 ? null : Math.max(...on.map((p) => p.months)) as BillingPeriod;
}

/** Highest discount among the periods that are on (the pricing page note); null when none. */
export function maxDiscountPercent(periods: readonly PeriodSetting[]): number | null {
  const best = Math.max(0, ...periods.filter((p) => p.enabled).map((p) => p.discountPercent));
  return best > 0 ? best : null;
}
