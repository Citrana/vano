import type { Id } from "../_generated/dataModel";
import type { PaymentProvider } from "./provider";
import type { PaymentOutcome, ProviderEvent } from "./types";

/**
 * Paystack (Kenya, KES), docs/payments.md "Paystack". Plain `fetch` and Web
 * Crypto, no SDK, so it runs in Convex's default runtime.
 *
 * - `start` initialises a hosted transaction (card or M-Pesa) and returns
 *   its checkout URL. The amount comes from the stored payment row, which
 *   `billing.startCheckout` priced from the plan config.
 * - A webhook is only a hint: `parseCallback` checks `x-paystack-signature`
 *   (HMAC-SHA512 of the raw body), then asks Paystack's verify API what
 *   really happened. Nothing in the body is trusted.
 * - Every result carries `charged` (amount, currency, metadata) so
 *   `applyEvent` can refuse a success that doesn't match our payment.
 *
 * `PAYSTACK_SECRET_KEY` is read here only; it is never logged or returned.
 */

const API = "https://api.paystack.co";

export function paystackKey(): string | null {
  return process.env.PAYSTACK_SECRET_KEY?.trim() || null;
}

/** The key is a test key (`sk_test_…`): the UI shows "Test payment". */
export function paystackTestMode(): boolean {
  return paystackKey()?.startsWith("sk_test") ?? false;
}

/** Our reference for a payment. Paystack allows letters, digits, `-`, `.` and `=` only. */
export function paystackRef(paymentId: Id<"payments">): string {
  return `vano-${paymentId}`;
}

export function paymentIdOfRef(reference: string): string | null {
  return reference.startsWith("vano-") ? reference.slice(5) : null;
}

const encoder = new TextEncoder();

function toHex(bytes: ArrayBuffer): string {
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function signBody(body: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-512" }, false, [
    "sign",
  ]);
  return toHex(await crypto.subtle.sign("HMAC", key, encoder.encode(body)));
}

/** Constant-time string comparison. */
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function validSignature(body: string, signature: string | null): Promise<boolean> {
  const secret = paystackKey();
  if (!secret || !signature) return false;
  return sameText(await signBody(body, secret), signature.trim().toLowerCase());
}

/** `abandoned` and `ongoing` stay pending: the buyer may still finish (or retry) on the checkout page. */
function outcomeOf(status: unknown): PaymentOutcome {
  switch (status) {
    case "success":
      return "succeeded";
    case "failed":
    case "reversed":
      return "failed";
    default:
      return "pending";
  }
}

const text = (value: unknown): string | undefined => (typeof value === "string" ? value : undefined);

/** Asks Paystack for a transaction's real state. Null = unreachable or unknown reference. */
export async function verifyTransaction(reference: string): Promise<ProviderEvent | null> {
  const secret = paystackKey();
  if (!secret) return null;
  let body: unknown;
  try {
    const response = await fetch(`${API}/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${secret}` },
    });
    if (!response.ok) return null;
    body = await response.json();
  } catch {
    return null;
  }
  const data = (body as { data?: Record<string, unknown> } | null)?.data;
  if (!data || typeof data !== "object") return null;
  const outcome = outcomeOf(data.status);
  const metadata = (data.metadata && typeof data.metadata === "object" ? data.metadata : {}) as Record<string, unknown>;
  return {
    eventId: `paystack_${reference}_${outcome}`,
    providerRef: reference,
    outcome,
    failureCode: outcome === "failed" ? (text(data.gateway_response) ?? text(data.status))?.slice(0, 80) : undefined,
    charged: {
      amountMinor: typeof data.amount === "number" ? data.amount : -1,
      currency: text(data.currency) ?? "",
      paymentId: text(metadata.paymentId),
      shopId: text(metadata.shopId),
      plan: text(metadata.plan),
      period: text(metadata.period),
    },
  };
}

export type WebhookResult =
  /** Wrong or missing signature, or an unreadable body: 401. */
  | { kind: "rejected" }
  /** Signed, but not a charge result we act on: 200, nothing to do. */
  | { kind: "ignored" }
  /** Signed charge, but Paystack's verify API didn't answer: 503 so Paystack retries. */
  | { kind: "unavailable" }
  | { kind: "event"; event: ProviderEvent };

/**
 * The webhook rules in one place (used by `POST /paystack/webhook`): signature
 * first, then only `charge.success` is acted on, and only after asking
 * Paystack's verify API (the body itself is never trusted).
 */
export async function readWebhook(raw: string, signature: string | null): Promise<WebhookResult> {
  if (!(await validSignature(raw, signature))) return { kind: "rejected" };
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return { kind: "rejected" };
  }
  const { event, data } = (body ?? {}) as { event?: unknown; data?: { reference?: unknown } };
  const reference = text(data?.reference);
  if (event !== "charge.success" || !reference || paymentIdOfRef(reference) === null) return { kind: "ignored" };
  const verified = await verifyTransaction(reference);
  return verified ? { kind: "event", event: verified } : { kind: "unavailable" };
}

export const paystackProvider: PaymentProvider = {
  id: "paystack",

  async start({ paymentId, amountMinor, currency, email, shopId, plan, period, channels }) {
    const secret = paystackKey();
    const site = process.env.SITE_URL?.replace(/\/+$/, "");
    if (!secret || !site || !email) throw new Error("Paystack is not configured");
    const reference = paystackRef(paymentId);
    const response = await fetch(`${API}/transaction/initialize`, {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        amount: amountMinor,
        currency,
        reference,
        channels: channels ?? ["card", "mobile_money"],
        callback_url: `${site}/dashboard/settings/plan/checkout/${paymentId}`,
        metadata: { paymentId, shopId, plan, period: String(period ?? 1) },
      }),
    });
    const body = (await response.json().catch(() => null)) as { status?: boolean; data?: { authorization_url?: unknown } } | null;
    const url = body?.data?.authorization_url;
    if (!response.ok || body?.status !== true || typeof url !== "string" || !url.startsWith("https://")) {
      throw new Error("Paystack did not start the transaction");
    }
    return { providerRef: reference, next: { kind: "redirect", url } };
  },

  /** Webhook for the generic route: anything but a verified result is rejected. */
  async parseCallback(request) {
    const result = await readWebhook(await request.text(), request.headers.get("x-paystack-signature"));
    return result.kind === "event" ? result.event : null;
  },

  async checkStatus(providerRef) {
    return await verifyTransaction(providerRef);
  },
};
