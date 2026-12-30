import { authTables } from "@convex-dev/auth/server";
import { defineSchema, defineTable } from "convex/server";
import { qrFrameValidator } from "./lib/shopQr";
import { v } from "convex/values";
import { socialsValidator } from "./lib/shopInfo";
import { templateIdValidator } from "./lib/templates/registry";
import { auditActionValidator, auditDetailsValidator, auditTargetTypeValidator } from "./lib/audit";
import { audienceValidator, categoryValidator, conditionValidator, languageValidator } from "./lib/catalog";
import {
  changeFlagValidator,
  changeStatusValidator,
  protectedFieldValidator,
} from "./lib/changeRequests";
import { assistedStateValidator, claimStatusValidator } from "./lib/assisted";
import { notificationKindValidator } from "./notifications/kinds";
import { notificationCategoryValidator, notificationDataValidator } from "./notifications/types";
import { currencyValidator } from "./lib/money";
import {
  campaignAudienceValidator,
  campaignStatusValidator,
  campaignTypeValidator,
  contentValidator,
  recipientStatusValidator,
  skipReasonValidator,
} from "./lib/campaigns/types";
import { trialEmailKindValidator } from "./lib/trialEmails";
import { storedLookValidator } from "./lib/looks/validators";
import { saleDiscountValidator, saleDisplayValidator, saleTargetValidator } from "./lib/sales/validators";
import { bundleGroupValidator, bundleSourceValidator } from "./lib/bundles/validators";
import { codeDiscountValidator, codeTargetValidator } from "./lib/discountCodes/validators";
import {
  productEventKindValidator,
  recordOfferValidator,
  recordStatusValidator,
  saleSourceValidator,
} from "./lib/salesRecords/validators";
import {
  nextActionValidator,
  paymentOutcomeValidator,
  paymentStatusValidator,
  providerIdValidator,
} from "./payments/types";
import { methodValidator } from "./lib/paymentMethods";
import { periodValidator } from "./lib/billingPeriods";
import { exceptionEndValidator, featureValueValidator, planConfigFields } from "./lib/planValidators";
import {
  planChangeStatusValidator,
  planIdValidator,
  subscriptionSourceValidator,
  subscriptionStatusValidator,
} from "./lib/plans";
import {
  permissionValidator,
  roleKeyValidator,
  shopStatusValidator,
  userStatusValidator,
} from "./lib/permissions";
import {
  activityDetailsValidator,
  activityKindValidator,
  inviteStatusValidator,
  memberStatusValidator,
  teamRoleValidator,
} from "./lib/team";

export default defineSchema({
  ...authTables,

  /**
   * Convex Auth's codes table, unchanged, plus an index so
   * `authCodeJobs.cleanup` can delete expired codes (CLAUDE.md "Auth codes").
   */
  authVerificationCodes: defineTable({
    accountId: v.id("authAccounts"),
    provider: v.string(),
    code: v.string(),
    expirationTime: v.number(),
    verifier: v.optional(v.string()),
    emailVerified: v.optional(v.string()),
    phoneVerified: v.optional(v.string()),
  })
    .index("accountId", ["accountId"])
    .index("code", ["code"])
    .index("by_expirationTime", ["expirationTime"]),

  /**
   * Convex Auth's users table plus role and status. `roleId` / `status`
   * stay optional until `migrations:rbacV1` has run everywhere: until then
   * a missing role counts as seller and a missing status as active
   * (`convex/lib/access.ts`).
   */
  users: defineTable({
    name: v.optional(v.string()),
    image: v.optional(v.string()),
    email: v.optional(v.string()),
    emailVerificationTime: v.optional(v.number()),
    phone: v.optional(v.string()),
    phoneVerificationTime: v.optional(v.number()),
    isAnonymous: v.optional(v.boolean()),
    roleId: v.optional(v.id("roles")),
    status: v.optional(userStatusValidator),
    /** When the welcome email was queued (convex/emails/welcome.ts): sent once per account. */
    welcomeEmailSentAt: v.optional(v.number()),
    /** The screen language at sign-up, for auth code emails (convex/emails/authCode.ts). */
    language: v.optional(languageValidator),
    /** The shop the seller screens show (own shop or a team membership; lib/shopAccess.ts). */
    activeShopId: v.optional(v.id("shops")),
    /**
     * An invite token sent with a sign-up (convex/auth.ts), read and cleared
     * by `setUpNewAccount` so an invite works while sign-up is closed.
     */
    pendingInvite: v.optional(v.string()),
    /**
     * The invite that let this account in while public sign-up was closed
     * (CLAUDE.md "Team accounts"): such an account can only join that shop,
     * not open its own, until sign-up opens (`canOpenShop`).
     */
    signedUpWithInvite: v.optional(v.id("shopInvites")),
    /**
     * A placeholder created by an admin for a seller who has no account yet
     * (CLAUDE.md "Assisted shops"): no login, owns the shop until the claim
     * link is used, then deleted. Never an "existing account".
     */
    unclaimed: v.optional(v.boolean()),
    /** The shop an admin with `shops.support` is helping now (support mode). */
    supportShopId: v.optional(v.id("shops")),
  })
    .index("email", ["email"])
    .index("phone", ["phone"])
    .index("by_roleId_and_status", ["roleId", "status"])
    .index("by_status", ["status"])
    .searchIndex("search_email", { searchField: "email", filterFields: ["roleId", "status"] }),

  /**
   * Built-in roles have a `key`. Super admin permissions are never stored
   * (it has all of them); seller permissions are fixed in code.
   */
  roles: defineTable({
    name: v.string(),
    key: v.optional(roleKeyValidator),
    description: v.optional(v.string()),
    permissions: v.array(permissionValidator),
  })
    .index("by_key", ["key"])
    .index("by_name", ["name"]),

  /** Admin action history. `_creationTime` is when it happened. */
  auditLogs: defineTable({
    /** Absent for the terminal seed command. */
    actorId: v.optional(v.id("users")),
    actorEmail: v.string(),
    action: auditActionValidator,
    targetType: auditTargetTypeValidator,
    targetId: v.string(),
    targetLabel: v.string(),
    details: v.optional(auditDetailsValidator),
  })
    .index("by_actorId", ["actorId"])
    .index("by_action", ["action"])
    .index("by_actorId_and_action", ["actorId", "action"]),

  shops: defineTable({
    /** Set on creation, cleared by the first publish: that template needs no review. */
    firstTemplateOpen: v.optional(v.boolean()),
    ownerId: v.id("users"),
    name: v.string(),
    slug: v.string(),
    currency: currencyValidator,
    language: languageValidator,
    /** Legacy (before the central list): ignored, never read. Categories in use come from products. */
    categories: v.optional(v.array(categoryValidator)),
    /** Mix the product order on each visit (lib/mixProducts.ts); missing = on. */
    mixProducts: v.optional(v.boolean()),
    description: v.optional(v.string()),
    /** About and contact (lib/shopInfo.ts): free text, shown only when filled. */
    openingHours: v.optional(v.string()),
    deliveryAreas: v.optional(v.string()),
    /** Profile handles (no "@", no URL), linked with `socialUrl` (lib/shopInfo.ts). */
    socials: v.optional(socialsValidator),
    /** E.164, e.g. "+243812345678". */
    whatsappNumber: v.string(),
    city: v.string(),
    /** ISO 3166-1 alpha-2, e.g. "CD". */
    country: v.string(),
    logoId: v.optional(v.id("_storage")),
    /** IANA zone ("Africa/Kinshasa") for dates and a sale's day (lib/timeZone.ts); missing = UTC. */
    timeZone: v.optional(v.string()),
    /**
     * Legacy look picker, replaced by `shopLooks`. Moved there by
     * `migrations:looksV1`; drop this field once it has run everywhere.
     */
    theme: v.optional(v.union(v.literal("bold"), v.literal("soft"), v.literal("dark"))),
    /** Dashboard checklist progress the seller can't derive from data. */
    onboarding: v.optional(
      v.object({
        linkSharedAt: v.optional(v.number()),
        checklistHiddenAt: v.optional(v.number()),
      }),
    ),
    /** Optional until `migrations:rbacV1`; missing = active. */
    status: v.optional(shopStatusValidator),
    /** Created by an admin and not the owner's yet (lib/assisted.ts). Missing = an ordinary shop. */
    assistedState: v.optional(assistedStateValidator),
    /** The admin who created it (told what the owner answered). */
    assistedBy: v.optional(v.id("users")),
    /** `pendingAcceptance` only: the owner's answer is due by then (the offer is deleted after). */
    offerExpiresAt: v.optional(v.number()),
    /** "Let Shopvano help me": support may edit until then (lib/assisted.ts). */
    supportUntil: v.optional(v.number()),
  })
    .index("by_ownerId", ["ownerId"])
    .index("by_assistedState", ["assistedState"])
    .index("by_supportUntil", ["supportUntil"])
    .index("by_slug", ["slug"])
    .index("by_status_and_currency", ["status", "currency"])
    .index("by_currency", ["currency"])
    .searchIndex("search_name", { searchField: "name", filterFields: ["status", "currency"] }),

  /**
   * A shop's look (CLAUDE.md "Shop looks"): one row per shop, written only
   * by `convex/shopLooks.ts` and `admin/shopLooks.ts`. No row or no
   * `published` = the free look.
   */
  /** The shop's saved QR code design (CLAUDE.md "Shop QR code"); one row per shop. */
  shopQr: defineTable({
    shopId: v.id("shops"),
    fg: v.string(),
    bg: v.string(),
    frame: qrFrameValidator,
    showName: v.boolean(),
    logo: v.boolean(),
    updatedAt: v.number(),
  }).index("by_shopId", ["shopId"]),

  shopLooks: defineTable({
    shopId: v.id("shops"),
    /** Unpublished edits; only the owner sees them. */
    draft: v.optional(storedLookValidator),
    /** What visitors see (when the plan allows it). */
    published: v.optional(storedLookValidator),
    draftUpdatedAt: v.optional(v.number()),
    publishedAt: v.optional(v.number()),
    /** Set when an admin reset the look; the editor tells the seller. */
    resetByAdminAt: v.optional(v.number()),
    /**
     * Whether the published event & promo banner is live right now (queries
     * can't read the clock). Kept current by `shopLookJobs.syncSchedules`,
     * scheduled at its start and end.
     */
    promoLive: v.optional(v.boolean()),
    /**
     * Whether the published profile decoration is live right now (its
     * dates). Kept current by `shopLookJobs.syncSchedules`, like `promoLive`.
     */
    decorationLive: v.optional(v.boolean()),
    /** Whether the published announcement bar is live right now (its dates), like `promoLive`. */
    announcementLive: v.optional(v.boolean()),
  }).index("by_shopId", ["shopId"]),

  products: defineTable({
    shopId: v.id("shops"),
    name: v.string(),
    /** Integer minor units, in the shop's currency. */
    price: v.number(),
    category: categoryValidator,
    description: v.optional(v.string()),
    sizes: v.array(v.string()),
    /** Sizes "Doesn't apply" (sizes is empty). Missing = not said (old products). */
    sizesNotApplicable: v.optional(v.boolean()),
    colors: v.array(v.string()),
    /** 1–6 images; the first one is the cover. */
    imageIds: v.array(v.id("_storage")),
    soldOut: v.boolean(),
    updatedAt: v.number(),
    /** Hidden by an admin. Optional until `migrations:rbacV1`; missing = visible. */
    hidden: v.optional(v.boolean()),
    /**
     * Set when the seller chose to keep this product visible while the shop
     * is over its plan's product limit (CLAUDE.md "Billing").
     */
    pinnedAt: v.optional(v.number()),
    /** Shown in the shop's "Featured" section (CLAUDE.md "Shop looks"). */
    featured: v.optional(v.boolean()),
    /** Shows a "Few left" label (the seller's switch; there's no stock count). */
    fewLeft: v.optional(v.boolean()),
    /** When "Sold out" was last turned off (lib/restock.ts). */
    restockedAt: v.optional(v.number()),
    /**
     * In the "Back in stock" section: set with `restockedAt`, cleared by
     * `productJobs.endBackInStock` after RESTOCK_DAYS or when sold out again.
     */
    backInStock: v.optional(v.boolean()),
    /**
     * Pieces in stock (lib/stock.ts): required by the form on every plan;
     * missing only on products saved before (= not tracked). While the plan
     * has `stockManagement`, it drives `fewLeft` / `soldOut`.
     */
    pieces: v.optional(v.number()),
    /**
     * Stock page (CLAUDE.md "Stock"): net pieces sold all time and when the
     * last one sold, kept by `applyPieces`; the level (default
     * FEW_LEFT_MAX) at which the Stock page says "Running low".
     */
    soldPieces: v.optional(v.number()),
    lastSoldAt: v.optional(v.number()),
    lowStockAt: v.optional(v.number()),
    /**
     * What the seller paid per piece, integer minor units, 0 or more.
     * Private: required by the form, missing on older products, never
     * returned by public queries, only to sellers with `ownProducts.manage`.
     * Copied into recorded sales (`salesRecords.unitCost`).
     */
    costPrice: v.optional(v.number()),
    /** New or thrift (optional; a small badge and a shop filter). */
    condition: v.optional(conditionValidator),
    /** Women, men or kids (optional; a shop filter). */
    audience: v.optional(audienceValidator),
    /** The seller's product code, normalised (lib/productCode.ts), unique per shop. */
    code: v.optional(v.string()),
    /** Hidden from the shop by its seller (they can show it again; `hidden` is the admin's). */
    hiddenBySeller: v.optional(v.boolean()),
    /** "Keep first" in the mixed order (lib/mixProducts.ts); separate from `pinnedAt`. */
    mixFirstAt: v.optional(v.number()),
  })
    .index("by_shopId", ["shopId"])
    .index("by_shopId_and_category", ["shopId", "category"])
    .index("by_shopId_and_code", ["shopId", "code"])
    .index("by_hidden_and_category", ["hidden", "category"])
    .index("by_category", ["category"])
    .searchIndex("search_name", { searchField: "name", filterFields: ["hidden", "category"] }),

  /**
   * A shop's customers (CLAUDE.md "Sales tracking"): people the seller typed
   * or picked when recording a sale. Personal data: returned only with
   * `ownCustomers.view`. Written only through `lib/customerStore.ts` and
   * `convex/customers.ts`; purged with the shop.
   */
  customers: defineTable({
    shopId: v.id("shops"),
    name: v.optional(v.string()),
    /** E.164; unique per shop. */
    phone: v.optional(v.string()),
    /** Lower-cased name, only while there is no phone (to find the same person again). */
    nameKey: v.optional(v.string()),
    /** Private note (owner and Manager only, max `NOTE_MAX`); removed by clearing it, purged with the shop. */
    note: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_shopId_and_phone", ["shopId", "phone"])
    .index("by_shopId_and_nameKey", ["shopId", "nameKey"])
    .index("by_shopId_and_updatedAt", ["shopId", "updatedAt"]),

  /**
   * Recorded sales (CLAUDE.md "Sales tracking"): one row per sale a seller
   * marked, with a snapshot of the product so reports stay right when the
   * product is edited or deleted (`productId` may then point nowhere; the
   * photo is kept, see `deleteFilesNotIn`). Never deleted by a plan change
   * or a product deletion; reversed sales stay, `status: "reversed"`.
   * Written only by `convex/salesRecords.ts` (and purged with the shop).
   */
  salesRecords: defineTable({
    shopId: v.id("shops"),
    productId: v.id("products"),
    productName: v.string(),
    photoId: v.optional(v.id("_storage")),
    category: categoryValidator,
    size: v.optional(v.string()),
    color: v.optional(v.string()),
    currency: currencyValidator,
    /** Integer minor units: the product's normal price per item at the time. */
    normalUnitPrice: v.number(),
    /** What the customer paid per item (prefilled, editable: negotiated). */
    finalUnitPrice: v.number(),
    quantity: v.number(),
    /** finalUnitPrice × quantity. */
    total: v.number(),
    /** max(0, normalUnitPrice × quantity − total). */
    discount: v.number(),
    offer: v.optional(recordOfferValidator),
    /** Rows of one bundle sale share this id (CLAUDE.md "Bundles"); each row is one item. */
    bundleId: v.optional(v.string()),
    bundleName: v.optional(v.string()),
    source: saleSourceValidator,
    /** Personal data: only returned with `ownCustomers.view` (or an audited admin reveal). */
    customerName: v.optional(v.string()),
    /** E.164. */
    customerPhone: v.optional(v.string()),
    /**
     * The customer (`customers` table). New sales store only this link, so an
     * edit of the customer reaches every sale; older sales keep `customerName`
     * / `customerPhone` until `migrations:customersV1` links them.
     */
    customerId: v.optional(v.id("customers")),
    /** Optional private note (personal data, like the customer). */
    note: v.optional(v.string()),
    soldAt: v.number(),
    /** "YYYY-MM-DD" of `soldAt` in the shop's time zone (reports). */
    day: v.string(),
    /** This sale turned the product sold out (reversing it may put it back). */
    markedSoldOut: v.boolean(),
    /** Pieces this sale took from the product's stock (edits and reverses give them back). */
    piecesTaken: v.optional(v.number()),
    /**
     * The product's cost price per item when the sale was recorded (private,
     * for profit later); missing when the product had none. Never changed.
     */
    unitCost: v.optional(v.number()),
    status: recordStatusValidator,
    /** Returned items and the money given back (Business "returns and refunds"); the sale keeps its original figures. */
    refundedQuantity: v.optional(v.number()),
    refundedAmount: v.optional(v.number()),
    reversedAt: v.optional(v.number()),
    createdBy: v.id("users"),
    updatedAt: v.number(),
    version: v.number(),
  })
    .index("by_shopId_and_day", ["shopId", "day"])
    .index("by_shopId_and_soldAt", ["shopId", "soldAt"])
    .index("by_productId", ["productId"])
    .index("by_photoId", ["photoId"])
    .index("by_customerId", ["customerId"]),

  /**
   * A product's history (sold out on / off, sold, sale edited / reversed,
   * deleted), kept after the product is deleted. Written only through
   * `lib/productStock.ts`.
   */
  productEvents: defineTable({
    shopId: v.id("shops"),
    productId: v.id("products"),
    productName: v.string(),
    kind: productEventKindValidator,
    salesRecordId: v.optional(v.id("salesRecords")),
    /** Pieces moved (negative = taken) and the count right after; missing on older rows. */
    change: v.optional(v.number()),
    balance: v.optional(v.number()),
    note: v.optional(v.string()),
    at: v.number(),
    byUserId: v.optional(v.id("users")),
  })
    .index("by_productId_and_at", ["productId", "at"])
    .index("by_shopId", ["shopId"]),

  /**
   * Who uploaded each storage file. A file is claimed by the first seller
   * who attaches it, so nobody can attach (and later delete) someone
   * else's image.
   */
  uploads: defineTable({
    storageId: v.id("_storage"),
    /** Who uploaded it. */
    ownerId: v.id("users"),
    /**
     * The shop that owns it: every team member of that shop may attach it.
     * Missing on rows from before team accounts (then the owner's shop).
     */
    shopId: v.optional(v.id("shops")),
  }).index("by_storageId", ["storageId"]),

  /**
   * Team members of a shop (CLAUDE.md "Team accounts"). The owner is never a
   * row (`shops.ownerId`). Removing a member deletes the row. "Paused"
   * (plan without teams, or over the seat limit) is computed, never stored.
   */
  shopMembers: defineTable({
    shopId: v.id("shops"),
    userId: v.id("users"),
    role: teamRoleValidator,
    status: memberStatusValidator,
    invitedBy: v.id("users"),
    joinedAt: v.number(),
  })
    .index("by_shopId", ["shopId"])
    .index("by_userId", ["userId"])
    .index("by_shopId_and_userId", ["shopId", "userId"]),

  /**
   * One-time invite links. Only the SHA-256 of the token is stored; the
   * link is shown to the owner once (renewing makes a new one).
   */
  shopInvites: defineTable({
    shopId: v.id("shops"),
    role: teamRoleValidator,
    tokenHash: v.string(),
    /** Where Shopvano emailed the link, if the owner typed an address. */
    email: v.optional(v.string()),
    language: languageValidator,
    createdBy: v.id("users"),
    expiresAt: v.number(),
    status: inviteStatusValidator,
    acceptedBy: v.optional(v.id("users")),
    acceptedAt: v.optional(v.number()),
    /** When it was accepted, revoked or (for cleanup) when it expired. */
    endedAt: v.optional(v.number()),
    /**
     * The account created with this link while public sign-up was closed:
     * the link can't create another account, and only this one may accept
     * it. Cleared by "New link" (`renewInvite`).
     */
    claimedBy: v.optional(v.id("users")),
    claimedAt: v.optional(v.number()),
  })
    .index("by_tokenHash", ["tokenHash"])
    .index("by_claimedBy", ["claimedBy"])
    .index("by_shopId_and_status", ["shopId", "status"])
    .index("by_status_and_expiresAt", ["status", "expiresAt"])
    .index("by_status_and_endedAt", ["status", "endedAt"]),

  /**
   * One-time claim links of unclaimed shops (CLAUDE.md "Assisted shops").
   * Only the SHA-256 of the token is stored; the link is shown to the admin
   * once and emailed to `email`.
   */
  shopClaims: defineTable({
    shopId: v.id("shops"),
    /** The placeholder account that owns the shop until the claim. */
    placeholderId: v.id("users"),
    email: v.string(),
    tokenHash: v.string(),
    language: languageValidator,
    createdBy: v.id("users"),
    expiresAt: v.number(),
    status: claimStatusValidator,
    claimedBy: v.optional(v.id("users")),
    claimedAt: v.optional(v.number()),
    endedAt: v.optional(v.number()),
  })
    .index("by_tokenHash", ["tokenHash"])
    .index("by_shopId_and_status", ["shopId", "status"])
    .index("by_claimedBy", ["claimedBy"])
    .index("by_status_and_endedAt", ["status", "endedAt"]),

  /**
   * Who did what in a shop (products, offers, recorded sales, settings,
   * team), written only by `logShopActivity` (lib/shopActivity.ts).
   */
  shopActivity: defineTable({
    shopId: v.id("shops"),
    actorId: v.id("users"),
    kind: activityKindValidator,
    targetId: v.optional(v.string()),
    targetLabel: v.string(),
    details: v.optional(activityDetailsValidator),
    /** Done by Shopvano support (shown as "Shopvano support", never as the admin). */
    viaSupport: v.optional(v.boolean()),
    at: v.number(),
  })
    .index("by_shopId_and_at", ["shopId", "at"])
    .index("by_at", ["at"]),

  /**
   * Template switches of live shops, approved by Shopvano admins (CLAUDE.md
   * "Shop templates"). One pending per shop. `revertUntil` is set on approval
   * and cleared when the window ends (templateRequests.endRevert).
   */
  /** A seller's "Suggest a category" request (CLAUDE.md "Categories"); admins mark it handled. Never creates a category. */
  categorySuggestions: defineTable({
    shopId: v.id("shops"),
    userId: v.id("users"),
    shopName: v.string(),
    /** As typed (2–40 characters). */
    name: v.string(),
    /** Lower case, single spaces: the duplicate check per shop. */
    nameKey: v.string(),
    note: v.optional(v.string()),
    status: v.union(v.literal("new"), v.literal("done"), v.literal("declined")),
    decidedBy: v.optional(v.id("users")),
    decidedAt: v.optional(v.number()),
  })
    .index("by_status", ["status"])
    .index("by_shopId_and_nameKey", ["shopId", "nameKey"]),

  templateRequests: defineTable({
    shopId: v.id("shops"),
    requesterId: v.id("users"),
    fromTemplate: templateIdValidator,
    toTemplate: templateIdValidator,
    status: changeStatusValidator,
    decidedById: v.optional(v.id("users")),
    decidedAt: v.optional(v.number()),
    decisionReason: v.optional(v.string()),
    addedSections: v.optional(v.boolean()),
    revertUntil: v.optional(v.number()),
    revertedAt: v.optional(v.number()),
    shopName: v.string(),
    searchText: v.string(),
  })
    .index("by_shopId", ["shopId"])
    .index("by_shopId_and_status", ["shopId", "status"])
    .index("by_status", ["status"])
    .searchIndex("search_text", { searchField: "searchText", filterFields: ["status"] }),

  /** Platform settings: a single document (see convex/lib/settings.ts). */
  platformSettings: defineTable({
    signupEnabled: v.boolean(),
    /** Template switches need an admin's approval (missing = on). */
    templateApproval: v.optional(v.boolean()),
    /** Templates sellers can no longer choose (missing = none). */
    disabledTemplates: v.optional(v.array(templateIdValidator)),
    announcement: v.optional(v.object({ en: v.string(), fr: v.string() })),
    /** Resend's daily sending limit for campaign planning (missing = `DEFAULT_DAILY_EMAIL_LIMIT`). */
    emailDailyLimit: v.optional(v.number()),
  }),

  /**
   * One-time permission for the terminal seed command to create an
   * account while public sign-up is closed (created by internal code only).
   */
  signupBypasses: defineTable({
    email: v.string(),
    expiresAt: v.number(),
  }).index("by_email", ["email"]),

  /**
   * The plan configuration (CLAUDE.md "Billing"): a single document with
   * every plan's name, prices, trial and visibility, and every feature's
   * value per plan plus its pricing-page text. Read and written only
   * through convex/lib/planConfig.ts; seeded from planDefaults.ts.
   */
  planConfig: defineTable(planConfigFields),

  /**
   * A feature or a higher limit given to one shop until `endsAt`, with a
   * reason (partner, support case). `active` is cleared at `endsAt` by
   * `planExceptionJobs.expire` (queries never read the clock) or on revoke.
   * `feature` is a key of convex/lib/planFeatures.ts.
   */
  planExceptions: defineTable({
    shopId: v.id("shops"),
    feature: v.string(),
    value: featureValueValidator,
    endsAt: v.number(),
    reason: v.string(),
    createdBy: v.id("users"),
    active: v.boolean(),
    endedAt: v.optional(v.number()),
    endedBy: v.optional(v.id("users")),
    endedReason: v.optional(exceptionEndValidator),
  })
    .index("by_shopId_and_active", ["shopId", "active"])
    .index("by_active_and_endsAt", ["active", "endsAt"]),

  /** One row per one-time data migration (e.g. "rbacV1"). */
  migrations: defineTable({
    name: v.string(),
    status: v.union(v.literal("running"), v.literal("done")),
    startedAt: v.number(),
    doneAt: v.optional(v.number()),
    /** What a migration did, by outcome (e.g. `productColorsV1`: products, changed, exact, nearest, fallback). */
    counts: v.optional(v.record(v.string(), v.number())),
  }).index("by_name", ["name"]),

  /**
   * One per shop (CLAUDE.md "Billing"). Written only through
   * convex/lib/subscriptions.ts. `periodEnd` is absent on Free.
   * `shopName` is a copy for admin search, kept in sync by `shops.update`.
   */
  subscriptions: defineTable({
    shopId: v.id("shops"),
    shopName: v.string(),
    plan: planIdValidator,
    status: subscriptionStatusValidator,
    periodStart: v.number(),
    periodEnd: v.optional(v.number()),
    /** The paid days inside the period (the upgrade credit counts only these). */
    paidStart: v.optional(v.number()),
    paidEnd: v.optional(v.number()),
    /** What the paid window is worth (paid + credit carried in), minor units: the upgrade credit is this pro rata. Absent on older rows. */
    paidMinor: v.optional(v.number()),
    /** Set when a trial moved to Free (`expireIfDue`); cleared by any later plan change. */
    trialEndedAt: v.optional(v.number()),
    source: subscriptionSourceValidator,
    updatedAt: v.number(),
  })
    .index("by_shopId", ["shopId"])
    .index("by_status_and_periodEnd", ["status", "periodEnd"])
    .index("by_status_and_trialEndedAt", ["status", "trialEndedAt"])
    .index("by_plan_and_status_and_periodEnd", ["plan", "status", "periodEnd"])
    .index("by_plan_and_periodEnd", ["plan", "periodEnd"])
    .index("by_periodEnd", ["periodEnd"])
    .searchIndex("search_shopName", { searchField: "shopName", filterFields: ["plan", "status"] }),

  /**
   * Plan payments. The amount comes from the plan config and
   * `quotePurchase` (convex/lib/subscriptions.ts), never from the client. Results from the provider are applied only by
   * `payments/core.applyResult`; `appliedAt` is set in the same transaction
   * that extends the plan, so a payment can never extend it twice.
   * `shopName` is a snapshot taken when the payment started.
   */
  payments: defineTable({
    shopId: v.id("shops"),
    shopName: v.string(),
    userId: v.id("users"),
    plan: planIdValidator,
    /** What the seller pays: the plan price minus `creditMinor`. */
    amountMinor: v.number(),
    /** Credit for paid days left on a lower plan (Pro → Business). */
    creditMinor: v.optional(v.number()),
    /** The billing period bought (lib/billingPeriods.ts), computed by the server in `startCheckout`; absent = 1 month, no discount. */
    periodMonths: v.optional(periodValidator),
    periodDays: v.optional(v.number()),
    /** The percent discount of the period at purchase time, and the price before it (`months × monthly`). */
    discountPercent: v.optional(v.number()),
    listMinor: v.optional(v.number()),
    currency: currencyValidator,
    provider: providerIdValidator,
    providerRef: v.optional(v.string()),
    /** Set once the provider accepted it (status → pending). */
    next: v.optional(nextActionValidator),
    status: paymentStatusValidator,
    /** What the buyer chose in the plan dialog (lib/paymentMethods.ts); absent on older payments. */
    country: v.optional(v.string()),
    method: v.optional(methodValidator),
    /** Started with a test setup (mock, or a Paystack `sk_test` key). Absent on older payments: see `isTestPayment`. */
    testMode: v.optional(v.boolean()),
    /** The provider said "still processing" (e.g. waiting for the bank). */
    pendingReportedAt: v.optional(v.number()),
    failureCode: v.optional(v.string()),
    completedAt: v.optional(v.number()),
    appliedAt: v.optional(v.number()),
    periodEndAfter: v.optional(v.number()),
    /** The receipt email was scheduled (convex/emails/planEmails.ts), in the transaction that applied the payment. */
    receiptEmailAt: v.optional(v.number()),
  })
    .index("by_shopId", ["shopId"])
    .index("by_shopId_and_status", ["shopId", "status"])
    .index("by_provider_and_providerRef", ["provider", "providerRef"])
    .index("by_status", ["status"])
    .index("by_plan", ["plan"])
    .index("by_plan_and_status", ["plan", "status"])
    .searchIndex("search_shopName", { searchField: "shopName", filterFields: ["plan", "status"] }),

  /** Every result received from a payment provider, deduplicated by event id. */
  paymentEvents: defineTable({
    provider: providerIdValidator,
    eventId: v.string(),
    paymentId: v.id("payments"),
    outcome: paymentOutcomeValidator,
    receivedAt: v.number(),
  })
    .index("by_provider_and_eventId", ["provider", "eventId"])
    .index("by_paymentId", ["paymentId"]),

  /**
   * A lower plan (or Free) the seller chose (`billing.scheduleDowngrade`,
   * docs/payments.md section 15). Nothing changes now: the current plan runs
   * to `effectiveAt` (its end), and nothing renews by itself. It counts only
   * while the plan still has that end (`isPendingChange`); "Keep my plan"
   * marks it `kept`, choosing another lower plan `replaced`. `emailSentAt`
   * makes the confirmation email go once. Purged with the shop.
   */
  planChanges: defineTable({
    shopId: v.id("shops"),
    userId: v.id("users"),
    fromPlan: planIdValidator,
    toPlan: planIdValidator,
    effectiveAt: v.number(),
    /** When the shop moves to Free (end + grace days). */
    freeAt: v.number(),
    status: planChangeStatusValidator,
    keptAt: v.optional(v.number()),
    emailSentAt: v.optional(v.number()),
  }).index("by_shopId_and_status", ["shopId", "status"]),

  /**
   * Trial reminder emails sent (CLAUDE.md "Emails", convex/lib/trialEmails.ts):
   * one row per shop × kind × trial end, written in the same transaction
   * that schedules the email, so a rerun never sends twice. `day` is the
   * UTC day it was sent, for the daily limit. Purged with the shop.
   */
  trialEmails: defineTable({
    shopId: v.id("shops"),
    kind: trialEmailKindValidator,
    trialEnd: v.number(),
    day: v.string(),
    sentAt: v.number(),
  })
    .index("by_shopId_and_kind_and_trialEnd", ["shopId", "kind", "trialEnd"])
    .index("by_day", ["day"]),

  /**
   * Renewal reminder emails for paid plans (convex/renewalReminderJobs.ts,
   * docs/payments.md): one row per shop × plan end × reminder (7, 3, 1 days).
   */
  renewalReminders: defineTable({
    shopId: v.id("shops"),
    periodEnd: v.number(),
    days: v.number(),
    day: v.string(),
    sentAt: v.number(),
  })
    .index("by_shopId_and_periodEnd", ["shopId", "periodEnd"])
    .index("by_day", ["day"]),

  /**
   * Admin campaign emails (CLAUDE.md "Campaign emails"). Written only by
   * convex/admin/campaigns.ts and convex/campaignJobs.ts. `counts` is kept
   * up to date with every recipient change (no scans).
   */
  emailCampaigns: defineTable({
    createdBy: v.id("users"),
    type: campaignTypeValidator,
    status: campaignStatusValidator,
    audience: campaignAudienceValidator,
    content: contentValidator,
    /** UTC ms; set while `scheduled`. */
    scheduledFor: v.optional(v.number()),
    startedAt: v.optional(v.number()),
    finishedAt: v.optional(v.number()),
    /** When the next sending tick is due (the hourly sweep restarts a chain that went quiet). */
    tickAt: v.optional(v.number()),
    /** Bumped by every edit (`CAMPAIGN_STALE`). */
    version: v.number(),
    counts: v.object({
      queued: v.number(),
      sent: v.number(),
      failed: v.number(),
      skipped: v.number(),
      cancelled: v.number(),
    }),
  })
    .index("by_status_and_scheduledFor", ["status", "scheduledFor"])
    .index("by_status", ["status"]),

  /** One row per recipient, frozen when sending starts (so the history is exact). */
  campaignRecipients: defineTable({
    campaignId: v.id("emailCampaigns"),
    userId: v.id("users"),
    email: v.string(),
    language: languageValidator,
    status: recipientStatusValidator,
    reason: v.optional(skipReasonValidator),
    /** UTC day it was handed to the email sender (the daily limit counts these). */
    sentDay: v.optional(v.string()),
    sentAt: v.optional(v.number()),
    /** Short provider / failure note once delivery gave up. */
    error: v.optional(v.string()),
  })
    .index("by_campaignId_and_status", ["campaignId", "status"])
    .index("by_sentDay", ["sentDay"]),

  /** Images uploaded by admins for campaign emails (kept apart from shop `uploads`). */
  campaignImages: defineTable({
    storageId: v.id("_storage"),
    uploadedBy: v.id("users"),
    campaignId: v.optional(v.id("emailCampaigns")),
  })
    .index("by_storageId", ["storageId"])
    .index("by_campaignId", ["campaignId"]),

  /** Seller opt-outs for campaign emails (missing row = receives everything). Written only by convex/emailPreferences.ts. */
  emailPreferences: defineTable({
    userId: v.id("users"),
    marketing: v.boolean(),
    tips: v.boolean(),
    updatedAt: v.number(),
  }).index("by_userId", ["userId"]),

  /** Per shop per UTC day. No personal data. */
  shopDailyStats: defineTable({
    shopId: v.id("shops"),
    day: v.string(),
    shopViews: v.number(),
    productViews: v.number(),
    whatsappClicks: v.number(),
    /** Shop views that came from a scanned QR code (`?src=qr`); also counted in `shopViews`. */
    qrViews: v.optional(v.number()),
  }).index("by_shopId_and_day", ["shopId", "day"]),

  /** Per product per UTC day. No personal data. */
  productDailyStats: defineTable({
    shopId: v.id("shops"),
    productId: v.id("products"),
    day: v.string(),
    views: v.number(),
    whatsappClicks: v.number(),
  })
    .index("by_productId_and_day", ["productId", "day"])
    .index("by_shopId_and_day", ["shopId", "day"]),

  /**
   * A seller's sale (CLAUDE.md "Sales"): a temporary price on top of the
   * products' real prices, which are never changed. Written only by
   * `convex/sales.ts`, `admin/sales.ts` and `saleJobs.ts`.
   */
  sales: defineTable({
    shopId: v.id("shops"),
    name: v.string(),
    discount: saleDiscountValidator,
    target: saleTargetValidator,
    startsAt: v.number(),
    endsAt: v.number(),
    /** Paused by the seller. */
    paused: v.boolean(),
    /** Paused by an admin, with the reason (the seller may resume). */
    adminPause: v.optional(v.object({ at: v.number(), reason: v.string() })),
    display: saleDisplayValidator,
    /**
     * In its dates and not paused, right now (queries can't read the
     * clock). Kept current by `saleJobs.sync`, scheduled at start and end.
     */
    live: v.boolean(),
    /** Bumped on every write; edits send the version they started from. */
    version: v.number(),
    updatedAt: v.number(),
  })
    .index("by_shopId", ["shopId"])
    .index("by_shopId_and_live", ["shopId", "live"])
    .index("by_live_and_endsAt", ["live", "endsAt"]),

  /**
   * "Any N items from a group for one price" (CLAUDE.md "Bundles"). Written
   * only by `convex/bundles.ts` (and admin moderation). `live` is stored,
   * like a sale's: queries never read the clock.
   */
  bundles: defineTable({
    shopId: v.id("shops"),
    name: v.string(),
    quantity: v.number(),
    price: v.number(),
    group: bundleGroupValidator,
    source: bundleSourceValidator,
    startsAt: v.number(),
    endsAt: v.optional(v.number()),
    paused: v.boolean(),
    adminPause: v.optional(v.object({ at: v.number(), reason: v.string() })),
    live: v.boolean(),
    version: v.number(),
    updatedAt: v.number(),
  })
    .index("by_shopId", ["shopId"])
    .index("by_shopId_and_live", ["shopId", "live"])
    .index("by_live", ["live"]),

  /** Views and WhatsApp clicks on a sale's items, per UTC day. No personal data. */
  saleDailyStats: defineTable({
    saleId: v.id("sales"),
    shopId: v.id("shops"),
    day: v.string(),
    views: v.number(),
    whatsappClicks: v.number(),
  }).index("by_saleId_and_day", ["saleId", "day"]),

  /**
   * A seller's discount code (CLAUDE.md "Discount codes"): customers type
   * it on a product page for a temporary price on top of the real one
   * (never changed). Written only by `convex/discountCodes.ts`,
   * `admin/discountCodes.ts`, `discountCodeJobs.ts` and the public
   * `redeemDiscountCode` (uses).
   */
  discountCodes: defineTable({
    shopId: v.id("shops"),
    /** Upper case, no spaces (`normalizeCode`); unique in the shop. */
    code: v.string(),
    discount: codeDiscountValidator,
    target: codeTargetValidator,
    startsAt: v.number(),
    endsAt: v.number(),
    /** Missing = no limit. */
    maxUses: v.optional(v.number()),
    /** Orders placed with the code (one per visitor and product). */
    uses: v.number(),
    /** Paused by the seller. */
    paused: v.boolean(),
    /** Paused by an admin, with the reason (the seller may resume). */
    adminPause: v.optional(v.object({ at: v.number(), reason: v.string() })),
    /**
     * In its dates, not paused and not used up, right now (queries can't
     * read the clock). Kept by `discountCodeJobs.sync` and every use.
     */
    live: v.boolean(),
    /** Bumped on every seller / admin write; edits send the version they started from. */
    version: v.number(),
    updatedAt: v.number(),
  })
    .index("by_shopId", ["shopId"])
    .index("by_shopId_and_code", ["shopId", "code"])
    .index("by_shopId_and_live", ["shopId", "live"])
    .index("by_live_and_endsAt", ["live", "endsAt"]),

  /**
   * One counted use of a code: a visitor (random browser id, nothing
   * personal) ordering a product with it. Counted once per visitor and
   * product, so tapping Order twice doesn't burn the maximum.
   */
  discountCodeUses: defineTable({
    codeId: v.id("discountCodes"),
    shopId: v.id("shops"),
    productId: v.id("products"),
    visitorId: v.string(),
    at: v.number(),
  })
    .index("by_codeId_and_visitorId_and_productId", ["codeId", "visitorId", "productId"]),

  /**
   * Requests to change a protected shop field (name, link, WhatsApp).
   * The live value only changes when an admin approves (CLAUDE.md
   * "Protected shop changes"). `shopName` / `searchText` are copies for
   * the admin list's search, taken when the request is made.
   */
  shopChangeRequests: defineTable({
    shopId: v.id("shops"),
    requesterId: v.id("users"),
    field: protectedFieldValidator,
    oldValue: v.string(),
    newValue: v.string(),
    reason: v.string(),
    status: changeStatusValidator,
    flags: v.array(changeFlagValidator),
    /** The brand the new value matched, when flagged "brand". */
    matchedBrand: v.optional(v.string()),
    decidedById: v.optional(v.id("users")),
    decidedAt: v.optional(v.number()),
    /** Required for a rejection; shown to the seller. */
    decisionReason: v.optional(v.string()),
    cooldownOverridden: v.optional(v.boolean()),
    shopName: v.string(),
    searchText: v.string(),
  })
    .index("by_shopId", ["shopId"])
    .index("by_shopId_and_field_and_status", ["shopId", "field", "status"])
    .index("by_status", ["status"])
    .index("by_field_and_status", ["field", "status"])
    .index("by_field", ["field"])
    .searchIndex("search_text", { searchField: "searchText", filterFields: ["status", "field"] }),

  /**
   * Old shop links after an approved change: `/<fromSlug>` redirects to the
   * shop's current link until `expiresAt`, and nobody else can take it
   * meanwhile. Deleted by `changeRequestJobs.cleanup` once expired.
   */
  slugRedirects: defineTable({
    fromSlug: v.string(),
    shopId: v.id("shops"),
    expiresAt: v.number(),
  })
    .index("by_fromSlug", ["fromSlug"])
    .index("by_shopId", ["shopId"])
    .index("by_expiresAt", ["expiresAt"]),

  /** One-time codes proving the seller owns a new WhatsApp number. Only a hash is stored. */
  phoneVerifications: defineTable({
    shopId: v.id("shops"),
    phone: v.string(),
    codeHash: v.string(),
    salt: v.string(),
    expiresAt: v.number(),
    attempts: v.number(),
    verifiedAt: v.optional(v.number()),
    usedAt: v.optional(v.number()),
  })
    .index("by_shopId", ["shopId"])
    .index("by_expiresAt", ["expiresAt"]),

  /**
   * In-app notifications (CLAUDE.md "Notifications"), one row per
   * recipient, written only by `notify` (convex/lib/notify.ts). The text is
   * built in the viewer's language from `data`; the link is computed from
   * it. `requiredPermission` is checked again on every read.
   */
  notifications: defineTable({
    userId: v.id("users"),
    category: notificationCategoryValidator,
    data: notificationDataValidator,
    requiredPermission: v.optional(permissionValidator),
    /**
     * Set for shop notifications sent to the team: `requiredPermission` is
     * then checked against the reader's access to THIS shop.
     */
    shopId: v.optional(v.id("shops")),
    dedupeKey: v.string(),
    readAt: v.optional(v.number()),
  })
    .index("by_userId", ["userId"])
    .index("by_userId_and_readAt", ["userId", "readAt"])
    .index("by_userId_and_category_and_readAt", ["userId", "category", "readAt"])
    .index("by_userId_and_category", ["userId", "category"])
    .index("by_userId_and_dedupeKey", ["userId", "dedupeKey"]),

  /**
   * Deprecated: replaced by `notifications`. Emptied by
   * `migrations:notificationsV1`; remove once it has run everywhere.
   */
  sellerNotifications: defineTable({
    userId: v.id("users"),
    shopId: v.id("shops"),
    kind: notificationKindValidator,
    requestId: v.id("shopChangeRequests"),
    readAt: v.optional(v.number()),
  }).index("by_userId_and_readAt", ["userId", "readAt"]),

});
