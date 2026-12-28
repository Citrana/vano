import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";
import { auth } from "./auth";
import { readWebhook } from "./payments/paystack";
import { providerById } from "./payments/registry";

const http = httpRouter();

auth.addHttpRoutes(http);

/**
 * Payment provider webhooks: POST /payments/callback/<provider>. The
 * provider verifies the request (`parseCallback`); anything it rejects is
 * a 400 and changes nothing. Accepted results go through `applyResult`,
 * which ignores duplicates (CLAUDE.md "Billing"). The mock has no webhooks.
 */
http.route({
  pathPrefix: "/payments/callback/",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const id = new URL(request.url).pathname.split("/").pop() ?? "";
    const provider = providerById(id);
    if (!provider) return new Response("Unknown provider", { status: 404 });
    const event = await provider.parseCallback(request);
    if (!event) return new Response("Rejected", { status: 400 });
    await ctx.runMutation(internal.payments.core.applyResult, { provider: provider.id, event });
    return new Response(null, { status: 200 });
  }),
});

/**
 * Paystack webhook: POST /paystack/webhook. Wrong signature = 401 and
 * nothing changes; events we don't act on = 200 (so Paystack stops
 * retrying); a charge is verified with Paystack's API before it is applied,
 * once per reference (`applyEvent` dedupes). docs/payments.md "Paystack".
 */
http.route({
  path: "/paystack/webhook",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const result = await readWebhook(await request.text(), request.headers.get("x-paystack-signature"));
    if (result.kind === "rejected") return new Response("Rejected", { status: 401 });
    if (result.kind === "unavailable") return new Response("Try again", { status: 503 });
    if (result.kind === "event") {
      await ctx.runMutation(internal.payments.core.applyResult, { provider: "paystack", event: result.event });
    }
    return new Response(null, { status: 200 });
  }),
});

export default http;
