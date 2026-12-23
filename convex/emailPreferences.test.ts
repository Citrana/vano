import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import { makeUnsubscribeToken } from "./lib/campaigns/token";
import { as, insertUser, newTest } from "./lib/test.utils";

describe("email preferences", () => {
  test("default to receiving everything; a seller can switch each type off and on; signed-out is refused", async () => {
    const t = newTest();
    const id = await insertUser(t, "s@shop.cd");
    expect(await as(t, id).query(api.emailPreferences.mine, {})).toEqual({ marketing: true, tips: true });
    await as(t, id).mutation(api.emailPreferences.setMine, { marketing: false, tips: true });
    expect(await as(t, id).query(api.emailPreferences.mine, {})).toEqual({ marketing: false, tips: true });
    await as(t, id).mutation(api.emailPreferences.setMine, { marketing: false, tips: false });
    await as(t, id).mutation(api.emailPreferences.setMine, { marketing: true, tips: false });
    expect(await as(t, id).query(api.emailPreferences.mine, {})).toEqual({ marketing: true, tips: false });
    expect(await t.run((ctx) => ctx.db.query("emailPreferences").collect())).toHaveLength(1);
    await expect(t.query(api.emailPreferences.mine, {})).rejects.toThrow(/NOT_AUTHENTICATED/);
    await expect(t.mutation(api.emailPreferences.setMine, { marketing: false, tips: false })).rejects.toThrow(/NOT_AUTHENTICATED/);
  });

  test("a preference only changes its owner's own row", async () => {
    const t = newTest();
    const a = await insertUser(t, "a@shop.cd");
    const b = await insertUser(t, "b@shop.cd");
    await as(t, a).mutation(api.emailPreferences.setMine, { marketing: false, tips: false });
    expect(await as(t, b).query(api.emailPreferences.mine, {})).toEqual({ marketing: true, tips: true });
  });

  test("the unsubscribe link works without signing in, only for its own user and type, and says nothing else", async () => {
    process.env.UNSUBSCRIBE_SECRET = "0123456789abcdef-secret";
    const t = newTest();
    const id = await insertUser(t, "a@shop.cd");
    const other = await insertUser(t, "b@shop.cd");
    const token = await makeUnsubscribeToken(id, "tips", "0123456789abcdef-secret");
    expect(await t.mutation(api.emailPreferences.unsubscribe, { token })).toBe("tips");
    expect(await as(t, id).query(api.emailPreferences.mine, {})).toEqual({ marketing: true, tips: false });
    expect(await as(t, other).query(api.emailPreferences.mine, {})).toEqual({ marketing: true, tips: true });
    // Repeating it is harmless.
    expect(await t.mutation(api.emailPreferences.unsubscribe, { token })).toBe("tips");
    await expect(t.mutation(api.emailPreferences.unsubscribe, { token: token.replace(id, other) })).rejects.toThrow(/UNSUBSCRIBE_INVALID/);
    await expect(t.mutation(api.emailPreferences.unsubscribe, { token: "x".repeat(400) })).rejects.toThrow(/UNSUBSCRIBE_INVALID/);
    delete process.env.UNSUBSCRIBE_SECRET;
    await expect(t.mutation(api.emailPreferences.unsubscribe, { token })).rejects.toThrow(/UNSUBSCRIBE_INVALID/);
  });
});
