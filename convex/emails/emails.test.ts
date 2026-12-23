import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { internal } from "../_generated/api";
import { newTest } from "../lib/test.utils";
import { maskEmail } from "./address";
import { EMAIL_MAX_ATTEMPTS, retryDelay } from "./config";
import { EMAIL_COLORS, escapeHtml, renderEmail } from "./layout";
import { activeEmailProviderId, emailMode } from "./registry";
import { resendProvider } from "./resend";
import { sendEmail, sendEmailNow } from "./send";
import { accountExistsEmail } from "./templates/accountExists";
import { authCodeEmail } from "./templates/authCode";
import { testEmail } from "./templates/test";
import { fill } from "./texts";

const ENV_KEYS = ["RESEND_API_KEY", "EMAIL_FROM", "EMAIL_REPLY_TO"] as const;

function setEnv(values: Partial<Record<(typeof ENV_KEYS)[number], string>>) {
  for (const key of ENV_KEYS) {
    if (values[key] === undefined) delete process.env[key];
    else process.env[key] = values[key];
  }
}

const RESEND = { RESEND_API_KEY: "re_test", EMAIL_FROM: "Shopvano <hello@vano.app>" };
const email = { to: "amani@gmail.com", subject: "Hi", html: "<p>Hi</p>", text: "Hi", idempotencyKey: "k1" };

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

beforeEach(() => {
  setEnv({});
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  setEnv({});
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("layout", () => {
  test("EN and FR texts, plum brand bar, plain-text version", () => {
    const en = testEmail("en", { sentAt: Date.UTC(2026, 10, 26, 9, 30) });
    const fr = testEmail("fr", { sentAt: Date.UTC(2026, 10, 26, 9, 30) });
    expect(en.subject).toBe("Shopvano test email");
    expect(fr.subject).toBe("E-mail de test Shopvano");
    expect(en.html).toContain('lang="en"');
    expect(fr.html).toContain('lang="fr"');
    expect(fr.html).toContain("L&#39;envoi d&#39;e-mails fonctionne");
    expect(en.html).toContain(EMAIL_COLORS.plum);
    expect(en.html).not.toMatch(/<style|var\(--/);
    expect(en.text).toContain("Sent on 2026-11-26 09:30 (UTC).");
    expect(fr.text).toContain("Envoyé le 2026-11-26 09:30 (UTC).");
    expect(en.text).not.toContain("<");
  });

  test("escapes every value and only links http(s) buttons", () => {
    const { html, text } = renderEmail({
      language: "en",
      preheader: "<b>pre</b>",
      heading: "<script>x</script>",
      paragraphs: ['A "quote" & <tag>'],
      steps: [{ title: "<i>Step</i>", body: "a & b" }],
      button: { label: "Open", url: "https://vano.app/?a=1&b=2" },
    });
    expect(html).toContain("&lt;i&gt;Step&lt;/i&gt;");
    expect(html).toContain("a &amp; b");
    expect(text).toContain("1. <i>Step</i>");
    expect(html).not.toContain("<script>x</script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("A &quot;quote&quot; &amp; &lt;tag&gt;");
    expect(html).toContain('href="https://vano.app/?a=1&amp;b=2"');
    expect(text).toContain("Open: https://vano.app/?a=1&b=2");

    const bad = renderEmail({ language: "en", preheader: "", heading: "h", paragraphs: [], button: { label: "X", url: "javascript:alert(1)" } });
    expect(bad.html).not.toContain("javascript:");
    expect(escapeHtml("'")).toBe("&#39;");
  });

  test("details rows: escaped label / value table, plain lines in the text version", () => {
    const { html, text } = renderEmail({
      language: "en",
      preheader: "",
      heading: "Receipt",
      paragraphs: ["Thanks"],
      details: [
        { label: "Plan", value: "Pro" },
        { label: "Reference", value: "<ref>" },
      ],
    });
    expect(html).toContain("&lt;ref&gt;");
    expect(html).not.toContain("<ref>");
    expect(text).toContain("Thanks\n\nPlan: Pro\nReference: <ref>\n");
    expect(renderEmail({ language: "en", preheader: "", heading: "h", paragraphs: [] }).html).not.toContain("Reference");
  });

  test("helpers", () => {
    expect(fill("Hi {name}, {missing}", { name: "Amani" })).toBe("Hi Amani, {missing}");
    expect(maskEmail("amani@gmail.com")).toBe("a•••@gmail.com");
    expect(maskEmail("nope")).toBe("•••");
    expect(retryDelay(0)).toBe(30_000);
    expect(retryDelay(99)).toBe(30 * 60_000);
  });
});

describe("registry", () => {
  test("log mode unless both the key and the sender are set", () => {
    expect(activeEmailProviderId()).toBe("log");
    expect(emailMode()).toEqual({ provider: "log", from: null });
    setEnv({ RESEND_API_KEY: "re_test" });
    expect(activeEmailProviderId()).toBe("log");
    setEnv({ EMAIL_FROM: "Shopvano <hello@vano.app>" });
    expect(activeEmailProviderId()).toBe("log");
    setEnv(RESEND);
    expect(emailMode()).toEqual({ provider: "resend", from: "Shopvano <hello@vano.app>" });
  });
});

describe("resend provider", () => {
  test("posts the email with the key, sender and idempotency key", async () => {
    setEnv({ ...RESEND, EMAIL_REPLY_TO: "help@vano.app" });
    const fetchMock = vi.fn(async () => jsonResponse(200, { id: "msg_1" }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await resendProvider.send(email)).toEqual({ ok: true, providerMessageId: "msg_1" });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.headers).toMatchObject({ Authorization: "Bearer re_test", "Idempotency-Key": "k1" });
    expect(JSON.parse(init.body as string)).toEqual({
      from: "Shopvano <hello@vano.app>",
      to: ["amani@gmail.com"],
      subject: "Hi",
      html: "<p>Hi</p>",
      text: "Hi",
      reply_to: "help@vano.app",
    });
  });

  test.each([
    [429, true],
    [500, true],
    [503, true],
    [401, false],
    [422, false],
  ])("status %i → retryable %s", async (status, retryable) => {
    setEnv(RESEND);
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(status, { message: "nope" })));
    expect(await resendProvider.send(email)).toMatchObject({ ok: false, retryable });
  });

  test("a network error is retryable, a missing config is not", async () => {
    setEnv(RESEND);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    expect(await resendProvider.send(email)).toMatchObject({ ok: false, retryable: true });
    setEnv({});
    expect(await resendProvider.send(email)).toMatchObject({ ok: false, retryable: false });
  });
});

describe("sendEmail + deliver", () => {
  const queue = (to = "Amani@Gmail.com ") =>
    async (ctx: Parameters<typeof sendEmail>[0]) => sendEmail(ctx, { to, subject: "Hi", html: "<p>Hi</p>", text: "Hi" });

  test("log mode: written to the log, nothing fetched", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const t = newTest();
    await t.run(queue());
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(console.log).toHaveBeenCalledWith(expect.stringContaining("a•••@gmail.com"));
  });

  test("rejects a bad address before scheduling anything", async () => {
    const t = newTest();
    await expect(t.run(queue("not-an-email"))).rejects.toThrow(/EMAIL_INVALID/);
  });

  test("retries temporary failures with the same key, then succeeds", async () => {
    vi.useFakeTimers();
    setEnv(RESEND);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(500, {}))
      .mockResolvedValueOnce(jsonResponse(429, {}))
      .mockResolvedValue(jsonResponse(200, { id: "msg_1" }));
    vi.stubGlobal("fetch", fetchMock);
    const t = newTest();
    await t.run(queue());
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const keys = fetchMock.mock.calls.map(([, init]) => (init as RequestInit & { headers: Record<string, string> }).headers["Idempotency-Key"]);
    expect(new Set(keys).size).toBe(1);
    expect(console.error).not.toHaveBeenCalled();
  });

  test("gives up after EMAIL_MAX_ATTEMPTS, never throws", async () => {
    vi.useFakeTimers();
    setEnv(RESEND);
    const fetchMock = vi.fn(async () => jsonResponse(503, {}));
    vi.stubGlobal("fetch", fetchMock);
    const t = newTest();
    await t.run(queue());
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(fetchMock).toHaveBeenCalledTimes(EMAIL_MAX_ATTEMPTS);
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("gave up"));
  });

  test("a permanent failure is not retried", async () => {
    vi.useFakeTimers();
    setEnv(RESEND);
    const fetchMock = vi.fn(async () => jsonResponse(422, { message: "domain not verified" }));
    vi.stubGlobal("fetch", fetchMock);
    const t = newTest();
    await t.action(internal.emails.send.deliver, { ...email, attempt: 0 });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("resend 422"));
  });
});

describe("layout: support footer", () => {
  const base = { preheader: "p", heading: "h", paragraphs: ["x"] };
  test("every email ends with a support mailto with a translated subject (EN, FR)", () => {
    const en = renderEmail({ ...base, language: "en" });
    const fr = renderEmail({ ...base, language: "fr" });
    expect(en.html).toContain('href="mailto:support@shopvano.com?subject=Shopvano%20support%3A%20I%20need%20help%20with%20an%20email"');
    expect(en.text).toContain("Need help? Write to us at support@shopvano.com");
    expect(fr.html).toContain("mailto:support@shopvano.com?subject=Support%20Shopvano");
    expect(fr.text).toContain("Besoin d’aide ? Écrivez-nous à support@shopvano.com");
  });
  test("the Convex env var CONTACT_EMAIL overrides the default; invalid values fall back", () => {
    process.env.CONTACT_EMAIL = "help@example.com";
    expect(renderEmail({ ...base, language: "en" }).text).toContain("help@example.com");
    process.env.CONTACT_EMAIL = "nope";
    expect(renderEmail({ ...base, language: "en" }).text).toContain("support@shopvano.com");
    delete process.env.CONTACT_EMAIL;
  });
  test("real templates carry it too", () => {
    expect(testEmail("fr", { sentAt: 0 }).html).toContain("mailto:support@shopvano.com");
  });
});

describe("layout: secondary button", () => {
  test("sits beside the main button, outlined, escaped, http(s) only, and in the text version", () => {
    const both = renderEmail({
      language: "en",
      preheader: "p",
      heading: "h",
      paragraphs: [],
      button: { label: "Log in", url: "https://vano.app/login" },
      secondaryButton: { label: "Reset <now>", url: "https://vano.app/forgot-password?email=a%40b.c&x=1" },
    });
    expect(both.html).toContain("Reset &lt;now&gt;");
    expect(both.html).toContain('href="https://vano.app/forgot-password?email=a%40b.c&amp;x=1"');
    expect(both.html).toContain(`border:1px solid ${EMAIL_COLORS.plum}`);
    expect(both.html.indexOf("Log in")).toBeLessThan(both.html.indexOf("Reset &lt;now&gt;"));
    expect(both.text).toContain("Log in: https://vano.app/login");
    expect(both.text).toContain("Reset <now>: https://vano.app/forgot-password?email=a%40b.c&x=1");

    const unsafe = renderEmail({
      language: "en",
      preheader: "p",
      heading: "h",
      paragraphs: [],
      secondaryButton: { label: "Bad", url: "javascript:alert(1)" },
    });
    expect(unsafe.html).not.toContain("javascript:");
    expect(unsafe.text).not.toContain("javascript:");
  });
});

describe("account exists email", () => {
  const urls = { loginUrl: "https://vano.app/login", resetUrl: "https://vano.app/forgot-password?email=a%40b.c" };

  test("EN and FR, Log in and Reset password buttons, no code", () => {
    const en = accountExistsEmail("en", urls);
    expect(en.subject).toBe("You already have a Shopvano account");
    expect(en.html).toContain("Log in");
    expect(en.html).toContain("Reset password");
    expect(en.text).toContain("Log in: https://vano.app/login");
    expect(en.text).toContain("Reset password: https://vano.app/forgot-password?email=a%40b.c");
    expect(en.text).not.toMatch(/^\d{6}$/m);

    const fr = accountExistsEmail("fr", urls);
    expect(fr.subject).toBe("Vous avez déjà un compte Shopvano");
    expect(fr.text).toContain("Se connecter: https://vano.app/login");
    expect(fr.text).toContain("Réinitialiser le mot de passe:");
  });

  test("without SITE_URL links it still explains, with no buttons", () => {
    const mail = accountExistsEmail("en", { loginUrl: null, resetUrl: null });
    // No buttons: the only link left is the support footer.
    expect(mail.html.match(/<a /g)).toHaveLength(1);
    expect(mail.html).toContain("mailto:support@shopvano.com");
    expect(mail.text).toContain("log in instead");
  });
});

describe("auth code email", () => {
  test("verify and reset, EN and FR, code in the subject and shown large, escaped", () => {
    const en = authCodeEmail("en", { kind: "verify", code: "042917", minutes: 15 });
    expect(en.subject).toBe("042917 is your Shopvano code");
    expect(en.html).toContain(">042917</p>");
    expect(en.html).toContain("letter-spacing:8px");
    expect(en.text).toMatch(/^042917$/m);
    expect(en.text).toContain("15 minutes");
    const fr = authCodeEmail("fr", { kind: "reset", code: "123456", minutes: 15 });
    expect(fr.subject).toBe("123456 est votre code de réinitialisation Shopvano");
    expect(fr.html).toContain('lang="fr"');
    expect(fr.text).toContain("déconnecté sur vos autres appareils");
    const odd = authCodeEmail("en", { kind: "verify", code: "<b>", minutes: 15 });
    expect(odd.html).toContain("&lt;b&gt;");
    expect(odd.html).not.toContain("<b>");
  });
});

describe("sendEmailNow", () => {
  const ctx = {} as never;
  const content = { to: " Amani@Gmail.com ", subject: "Hi", html: "<p>Hi</p>", text: "Hi" };

  test("log mode always works", async () => {
    expect(await sendEmailNow(ctx, content)).toEqual({ ok: true });
    expect(console.log).toHaveBeenCalledWith(expect.stringContaining("Subject: Hi"));
  });

  test("retries a temporary failure once, with the same idempotency key", async () => {
    setEnv(RESEND);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(503, { message: "down" }))
      .mockResolvedValueOnce(jsonResponse(200, { id: "msg_1" }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await sendEmailNow(ctx, content)).toEqual({ ok: true });
    const keys = fetchMock.mock.calls.map(([, init]) => (init as RequestInit & { headers: Record<string, string> }).headers["Idempotency-Key"]);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });

  test("reports a failure without throwing; masks the address in logs", async () => {
    setEnv(RESEND);
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(503, { message: "down" })));
    const result = await sendEmailNow(ctx, content);
    expect(result.ok).toBe(false);
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining(maskEmail("amani@gmail.com")));
    expect(console.error).not.toHaveBeenCalledWith(expect.stringContaining("amani@gmail.com"));
  });

  test("a permanent failure isn't retried", async () => {
    setEnv(RESEND);
    const fetchMock = vi.fn(async () => jsonResponse(422, { message: "bad from" }));
    vi.stubGlobal("fetch", fetchMock);
    expect((await sendEmailNow(ctx, content)).ok).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test("an invalid address is a failure, nothing is sent", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect((await sendEmailNow(ctx, { ...content, to: "nope" })).ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
