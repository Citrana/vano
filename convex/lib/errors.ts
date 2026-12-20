import { ConvexError } from "convex/values";

/**
 * Error codes thrown to the UI (CLAUDE.md "Security & ownership"). The UI
 * shows `Errors.<code>` from `messages/*.json` — add both translations
 * with every new code.
 */
export const ERROR_CODES = [
  "NOT_AUTHENTICATED",
  "EMAIL_INVALID",
  "PASSWORD_TOO_SHORT",
  "NOT_FOUND",
  "NO_SHOP",
  "SHOP_EXISTS",
  "SLUG_INVALID",
  "SLUG_RESERVED",
  "SLUG_TAKEN",
  "NAME_INVALID",
  "DESCRIPTION_TOO_LONG",
  "CITY_INVALID",
  "COUNTRY_INVALID",
  "PHONE_INVALID",
  "CATEGORIES_REQUIRED",
  "CATEGORY_NOT_IN_SHOP",
  "CATEGORY_IN_USE",
  "PRICE_INVALID",
  "TAGS_INVALID",
  "COLORS_INVALID",
  "IMAGES_COUNT",
  "IMAGE_INVALID",
  "TOO_MANY_PRODUCTS",
  "FORBIDDEN",
  "ACCOUNT_SUSPENDED",
  "SHOP_SUSPENDED",
  "SIGNUP_DISABLED",
  "LAST_SUPER_ADMIN",
  "CANNOT_MODIFY_SELF",
  "ROLE_BUILT_IN",
  "ROLE_IN_USE",
  "ROLE_NAME_INVALID",
  "ROLE_NAME_TAKEN",
  "PERMISSION_ESCALATION",
  "SUPER_ADMIN_EXISTS",
  "SEED_UNVERIFIED_ACCOUNT",
  "SEED_EXISTING_ACCOUNT",
  "SEED_ACCOUNT_IN_USE",
  "ACCOUNT_NOT_VERIFIED",
  "INVALID_CREDENTIALS",
  "ANNOUNCEMENT_INVALID",
  "PLAN_INVALID",
  "PLAN_LIMIT_PRODUCTS",
  "PLAN_LIMIT_PHOTOS",
  "PLAN_FEATURE_LOCKED",
  "PAYMENTS_UNAVAILABLE",
  "PAYMENT_NOT_OPEN",
  "REASON_INVALID",
  "DAYS_INVALID",
  "ONBOARDING_INCOMPLETE",
  "CHANGE_PENDING",
  "CHANGE_COOLDOWN",
  "CHANGE_SAME_VALUE",
  "CHANGE_REASON_INVALID",
  "REQUEST_NOT_PENDING",
  "TEMPLATE_REQUEST_PENDING",
  "TEMPLATE_REQUEST_SAME",
  "TEMPLATE_REVIEW_NOT_NEEDED",
  "TEMPLATE_REVERT_UNAVAILABLE",
  "CURRENCY_LOCKED",
  "PHONE_NOT_VERIFIED",
  "CODE_INVALID",
  "CODE_EXPIRED",
  "CODE_TOO_MANY_ATTEMPTS",
  "CODE_RATE_LIMITED",
  "VERIFICATION_UNAVAILABLE",
  "LOOK_INVALID",
  "LOOK_CONTRAST",
  "HERO_CARDS_REQUIRED",
  "LOOK_NO_DRAFT",
  "PROMO_SCHEDULE_INVALID",
  "DECORATION_SCHEDULE_INVALID",
  "ANNOUNCEMENT_SCHEDULE_INVALID",
  "INFO_TOO_LONG",
  "SOCIAL_INVALID",
  "PLAN_CONFIG_STALE",
  "PLAN_CONFIG_INVALID",
  "EXCEPTION_INVALID",
  "SALE_INVALID",
  "SALE_NAME_INVALID",
  "SALE_DISCOUNT_INVALID",
  "SALE_NO_PRODUCTS",
  "SALE_STEEP_UNCONFIRMED",
  "SALE_SCHEDULE_INVALID",
  "SALE_STALE",
  "TOO_MANY_SALES",
  "DISCOUNT_CODE_INVALID",
  "DISCOUNT_CODE_TAKEN",
  "DISCOUNT_CODE_DISCOUNT_INVALID",
  "DISCOUNT_CODE_SCHEDULE_INVALID",
  "DISCOUNT_CODE_NO_PRODUCTS",
  "DISCOUNT_CODE_MAX_USES_INVALID",
  "DISCOUNT_CODE_STALE",
  "TOO_MANY_DISCOUNT_CODES",
  "SALES_RECORD_INVALID",
  "SALES_RECORD_QUANTITY",
  "SALES_RECORD_PRICE",
  "SALES_RECORD_DATE",
  "SALES_RECORD_OPTION",
  "SALES_RECORD_CUSTOMER",
  "SALES_RECORD_STALE",
  "SALES_RECORD_REVERSED",
  "TIME_ZONE_INVALID",
  "SALES_RECORD_STOCK",
  "STOCK_INVALID",
  "STOCK_TRACKED",
  "COST_PRICE_INVALID",
  "PRODUCT_CODE_INVALID",
  "PRODUCT_CODE_TAKEN",
  "REPORT_INVALID",
  "EMAIL_MISSING",
  "TEST_EMAIL_RATE_LIMITED",
  "EMAIL_SEND_FAILED",
  "PLAN_LIMIT_TEAM",
  "INVITE_INVALID",
  "INVITE_EXPIRED",
  "INVITE_USED",
  "ALREADY_MEMBER",
  "INVITE_OWN_SHOP",
  "INVITE_RATE_LIMITED",
  "INVITE_CLAIMED",
  "INVITE_REVOKED",
  "SHOP_CREATION_CLOSED",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

/**
 * Throws `code` for the UI. `message` is an optional plain-English note for
 * operator commands run from the terminal (e.g. `seed:superAdmin`): the UI
 * never shows it, it maps the code (`Errors.<code>`).
 */
export function fail(code: ErrorCode, message?: string): never {
  throw new ConvexError(message === undefined ? { code } : { code, message });
}

/** Reads the code back from an error caught on the client. */
export function errorCodeOf(error: unknown): ErrorCode | null {
  if (error instanceof ConvexError) {
    const data: unknown = error.data;
    if (
      typeof data === "object" &&
      data !== null &&
      "code" in data &&
      typeof data.code === "string" &&
      (ERROR_CODES as readonly string[]).includes(data.code)
    ) {
      return data.code as ErrorCode;
    }
  }
  return null;
}
