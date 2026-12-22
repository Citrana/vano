import { describe, expect, test } from "vitest";
import { renderEmail } from "../../emails/layout";
import { campaignBudget, ACCOUNT_EMAIL_MARGIN, daysNeeded, startsAfterTrialWindow } from "./budget";
import { moveCount, nextWindowStart, EMPTY_COUNTS } from "./counts";
import { blockProblem, contentFor, contentProblem, isHttpsUrl, scheduleProblem, segmentProblem } from "./rules";
import { makeUnsubscribeToken, readUnsubscribeToken } from "./token";
import type { CampaignContent } from "./types";

const SECRET = "0123456789abcdef-secret";
const fill = (subject = "Hi") => ({ subject, blocks: [{ type: "text" as const, text: "Hello" }] });
const content = (fr = { subject: "", blocks: [] as CampaignContent["fr"]["blocks"] }): CampaignContent => ({ en: fill(), fr });

describe("rules", () => {
  test("https only for links and buttons", () => {
    expect(isHttpsUrl("https://shopvano.com/x")).toBe(true);
    for (const bad of ["http://x.com", "javascript:alert(1)", "data:text/html,x", "x.com", ""]) expect(isHttpsUrl(bad)).toBe(false);
    expect(blockProblem({ type: "button", label: "Go", url: "http://x.com" })).toBe("url");
    expect(blockProblem({ type: "button", label: "", url: "https://x.com" })).toBe("label");
    expect(blockProblem({ type: "text", text: "  " })).toBe("text");
  });

  test("English is required, French is all or nothing", () => {
    expect(contentProblem(content())).toBeNull();
    expect(contentProblem({ ...content(), en: { subject: "", blocks: [] } })).toEqual({ language: "en", problem: "subject" });
    expect(contentProblem(content({ subject: "Salut", blocks: [] }))).toEqual({ language: "fr", problem: "empty" });
    expect(contentProblem(content(fill("Salut")))).toBeNull();
  });

  test("a recipient gets their language, else English", () => {
    const both = content(fill("Salut"));
    expect(contentFor(both, "fr").content.subject).toBe("Salut");
    expect(contentFor(content(), "fr")).toMatchObject({ language: "en" });
    expect(contentFor(both, "en").content.subject).toBe("Hi");
  });

  test("segment and schedule limits", () => {
    expect(segmentProblem({ inactiveDays: 0 })).toBe(true);
    expect(segmentProblem({ inactiveDays: 30, country: "CD" })).toBe(false);
    expect(segmentProblem({ country: "cd" })).toBe(true);
    const now = 1_000_000;
    expect(scheduleProblem(now - 1, now)).toBe(true);
    expect(scheduleProblem(now + 60_000, now)).toBe(false);
    expect(scheduleProblem(now + 61 * 86_400_000, now)).toBe(true);
  });
});

describe("unsubscribe token", () => {
  test("round trips; a forged or altered token is refused", async () => {
    const token = await makeUnsubscribeToken("user123" as never, "marketing", SECRET);
    expect(await readUnsubscribeToken(token, SECRET)).toEqual({ userId: "user123", type: "marketing" });
    expect(await readUnsubscribeToken(token, "another-secret-value-here")).toBeNull();
    expect(await readUnsubscribeToken(token.replace("marketing", "tips"), SECRET)).toBeNull();
    expect(await readUnsubscribeToken(token.slice(0, -2) + "00", SECRET)).toBeNull();
    expect(await readUnsubscribeToken("nonsense", SECRET)).toBeNull();
    expect(await readUnsubscribeToken("a.notice.abcd", SECRET)).toBeNull();
  });
});

describe("daily budget", () => {
  test("limit minus the margin, trial reminders and campaign emails already sent", () => {
    expect(campaignBudget(100, 0, 0)).toBe(100 - ACCOUNT_EMAIL_MARGIN);
    expect(campaignBudget(100, 70, 0)).toBe(15);
    expect(campaignBudget(100, 70, 15)).toBe(0);
    expect(campaignBudget(100, 90, 40)).toBe(0);
    expect(daysNeeded(100, 15)).toBe(7);
    expect(daysNeeded(1, 15)).toBe(1);
    expect(daysNeeded(5, 0)).toBeNull();
  });

  test("starts after the trial window; next window is 08:00 UTC", () => {
    const at = (h: number) => Date.UTC(2026, 11, 22, h, 30);
    expect(startsAfterTrialWindow(at(7))).toBe(false);
    expect(startsAfterTrialWindow(at(8))).toBe(true);
    expect(nextWindowStart(at(7), 8, false)).toBe(Date.UTC(2026, 11, 22, 8));
    expect(nextWindowStart(at(9), 8, false)).toBe(Date.UTC(2026, 11, 23, 8));
    expect(nextWindowStart(at(9), 8, true)).toBe(Date.UTC(2026, 11, 23, 8));
  });

  test("counts move between statuses and never go negative", () => {
    const c = moveCount({ ...EMPTY_COUNTS, queued: 1 }, "queued", "sent");
    expect(c).toMatchObject({ queued: 0, sent: 1 });
    expect(moveCount(EMPTY_COUNTS, "sent", "failed")).toMatchObject({ sent: 0, failed: 1 });
  });
});

describe("campaign blocks in the layout", () => {
  const base = { language: "en" as const, preheader: "p", heading: "Subject", paragraphs: [] };

  test("escapes text, keeps https links only, adds the unsubscribe line only when given", () => {
    const { html, text } = renderEmail({
      ...base,
      blocks: [
        { type: "text", text: "Hi <script>alert(1)</script>\n\nSecond" },
        { type: "button", label: "Go <b>", url: "javascript:alert(1)" },
        { type: "button", label: "Shop", url: "https://shopvano.com" },
        { type: "image", url: "https://files.example/a.jpg", alt: 'A "pic"', link: "ftp://insecure.example" },
      ],
    });
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("javascript:");
    expect(html).toContain('href="https://shopvano.com"');
    expect(html).toContain("A &quot;pic&quot;");
    expect(html).not.toContain("insecure.example");
    expect(html).not.toContain("Unsubscribe");
    expect(text).toContain("Shop: https://shopvano.com");

    const withLink = renderEmail({ ...base, unsubscribe: { note: "Why:", label: "Unsubscribe", url: "https://shopvano.com/unsubscribe/x" } });
    expect(withLink.html).toContain('href="https://shopvano.com/unsubscribe/x"');
    expect(withLink.text).toContain("Unsubscribe: https://shopvano.com/unsubscribe/x");
  });
});
