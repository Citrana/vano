import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { fail } from "./errors";

/**
 * The shop's customers (CLAUDE.md "Sales tracking"): the only writer of the
 * `customers` table besides `convex/customers.ts`. A customer is found by
 * phone (unique per shop), else by lower-cased name while they have no phone.
 * Personal data: callers decide who may see it.
 */

export type CustomerFields = { name?: string; phone?: string };

/** Lower-cased, trimmed name (the key a phone-less customer is found by). */
export function nameKeyOf(name: string | undefined): string | undefined {
  const text = name?.trim().toLowerCase();
  return text ? text : undefined;
}

/** A sale's customer as the UI shows it: the linked customer, else the legacy fields on the sale. */
export function customerOfRecord(
  record: Pick<Doc<"salesRecords">, "customerId" | "customerName" | "customerPhone">,
  byId: ReadonlyMap<Id<"customers">, Doc<"customers">>,
): { name: string | undefined; phone: string | undefined } {
  const linked = record.customerId ? byId.get(record.customerId) : undefined;
  if (linked) return { name: linked.name, phone: linked.phone };
  return { name: record.customerName, phone: record.customerPhone };
}

/** Loads the customers the records point at (one read each, deduped). */
export async function loadCustomers(
  ctx: QueryCtx,
  records: readonly Pick<Doc<"salesRecords">, "customerId">[],
): Promise<Map<Id<"customers">, Doc<"customers">>> {
  const out = new Map<Id<"customers">, Doc<"customers">>();
  for (const r of records) {
    if (!r.customerId || out.has(r.customerId)) continue;
    const customer = await ctx.db.get("customers", r.customerId);
    if (customer) out.set(customer._id, customer);
  }
  return out;
}

/** The records with their customer's current name / phone in `customerName` / `customerPhone` (reads only). */
export async function withCustomerDetails<R extends Doc<"salesRecords">>(ctx: QueryCtx, records: readonly R[]): Promise<R[]> {
  const byId = await loadCustomers(ctx, records);
  return records.map((r) => {
    const { name, phone } = customerOfRecord(r, byId);
    return { ...r, customerName: name, customerPhone: phone };
  });
}

/** One of the shop's customers; another shop's is NOT_FOUND. */
export async function requireShopCustomer(ctx: QueryCtx, shopId: Id<"shops">, customerId: Id<"customers">): Promise<Doc<"customers">> {
  const customer = await ctx.db.get("customers", customerId);
  if (!customer || customer.shopId !== shopId) fail("NOT_FOUND");
  return customer;
}

/**
 * The customer for a typed name / phone (already cleaned: phone E.164):
 * the existing one, else a new row. A missing name on an existing customer
 * is filled in; a different typed name never overwrites (edit it instead).
 * Returns null when neither is given.
 */
export async function findOrCreateCustomer(
  ctx: MutationCtx,
  shopId: Id<"shops">,
  { name, phone }: CustomerFields,
  now: number,
): Promise<Id<"customers"> | null> {
  const cleanName = name?.trim() || undefined;
  const key = nameKeyOf(cleanName);
  if (phone === undefined && key === undefined) return null;
  const existing =
    phone !== undefined
      ? await ctx.db
          .query("customers")
          .withIndex("by_shopId_and_phone", (q) => q.eq("shopId", shopId).eq("phone", phone))
          .first()
      : await ctx.db
          .query("customers")
          .withIndex("by_shopId_and_nameKey", (q) => q.eq("shopId", shopId).eq("nameKey", key))
          .first();
  if (existing) {
    if (existing.name === undefined && cleanName !== undefined) {
      await ctx.db.patch("customers", existing._id, {
        name: cleanName,
        nameKey: phone === undefined ? key : undefined,
        updatedAt: now,
      });
    }
    return existing._id;
  }
  return await ctx.db.insert("customers", {
    shopId,
    name: cleanName,
    phone,
    nameKey: phone === undefined ? key : undefined,
    createdAt: now,
    updatedAt: now,
  });
}
