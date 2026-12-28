import { mockProvider } from "./mock";
import { paystackKey, paystackProvider } from "./paystack";
import type { PaymentProvider } from "./provider";
import type { ProviderId } from "./types";

/**
 * Which payment provider is live, from deployment env vars (set with
 * `npx convex env set`, never from the admin UI):
 *
 *   PAYSTACK_SECRET_KEY     Paystack is live whenever this is set (`sk_test_…` = test
 *                           payments, `sk_live_…` = real money). It wins over the mock.
 *   PAYMENTS_PROVIDER       "mock" for development only. Unset = payments off.
 *   PAYMENTS_MOCK_ENABLED   must be "true" for the mock to run. Never set it
 *                           on the production deployment.
 *
 * With payments off, checkout throws PAYMENTS_UNAVAILABLE and the billing
 * page shows "Talk to us".
 */

const PROVIDERS: Record<ProviderId, PaymentProvider> = {
  mock: mockProvider,
  paystack: paystackProvider,
};

/** True only when the mock is explicitly enabled on this deployment. */
export function mockEnabled(): boolean {
  return process.env.PAYMENTS_PROVIDER === "mock" && process.env.PAYMENTS_MOCK_ENABLED === "true";
}

export function activeProvider(): PaymentProvider | null {
  if (paystackKey() !== null) return PROVIDERS.paystack;
  const id = process.env.PAYMENTS_PROVIDER;
  if (id === "mock") return mockEnabled() ? PROVIDERS.mock : null;
  return null;
}

/** The provider by id, only if it's the live one (webhooks, status polls). */
export function providerById(id: string): PaymentProvider | null {
  const provider = activeProvider();
  return provider !== null && provider.id === id ? provider : null;
}
