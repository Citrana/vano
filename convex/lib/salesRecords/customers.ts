import { netOf } from "./pricing";

/**
 * The customer list (Business), pure: sales that carry a customer name
 * and / or phone, grouped by phone (else by lower-cased name), counting
 * confirmed sales after returns. Sales with neither are left out.
 */

export type CustomerRecord = {
  status: "recorded" | "reversed";
  customerName?: string;
  customerPhone?: string;
  quantity: number;
  total: number;
  refundedQuantity?: number;
  refundedAmount?: number;
  productName: string;
  soldAt: number;
};

export type Customer = {
  key: string;
  name: string | null;
  phone: string | null;
  orders: number;
  items: number;
  spent: number;
  lastAt: number;
  lastProduct: string;
};

export function buildCustomers(records: readonly CustomerRecord[]): Customer[] {
  const out = new Map<string, Customer>();
  for (const r of records) {
    const name = r.customerName?.trim() || undefined;
    const key = r.customerPhone ?? (name ? `name:${name.toLowerCase()}` : undefined);
    if (key === undefined || r.status !== "recorded") continue;
    const net = netOf(r);
    if (net.quantity === 0) continue;
    const c = out.get(key) ?? { key, name: null, phone: r.customerPhone ?? null, orders: 0, items: 0, spent: 0, lastAt: -1, lastProduct: "" };
    c.orders += 1;
    c.items += net.quantity;
    c.spent += net.total;
    // The latest sale names the customer and the last product.
    if (r.soldAt > c.lastAt) {
      c.lastAt = r.soldAt;
      c.lastProduct = r.productName;
      c.name = name ?? c.name;
    }
    c.name = c.name ?? name ?? null;
    out.set(key, c);
  }
  return [...out.values()].sort((a, b) => b.lastAt - a.lastAt);
}
