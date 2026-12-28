import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import { as, builtInRoles, insertUserWithRole, newTest, sellerWithShop } from "./lib/test.utils";

async function world() {
  const t = newTest();
  const ids = await builtInRoles(t);
  const admin = await insertUserWithRole(t, "boss@vano.app", ids.super_admin);
  const amani = await sellerWithShop(t, "amani@shop.cd");
  return { t, admin, amani };
}

describe("categorySuggestions.suggest", () => {
  test("stores a suggestion and notifies admins, never creating a category", async () => {
    const { t, admin, amani } = await world();
    await as(t, amani.userId).mutation(api.categorySuggestions.suggest, { name: "  Wedding   dresses ", note: "For brides" });
    const rows = await t.run((ctx) => ctx.db.query("categorySuggestions").collect());
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: "Wedding dresses", nameKey: "wedding dresses", note: "For brides", status: "new", shopId: amani.shopId });
    const inbox = await t.run((ctx) => ctx.db.query("notifications").collect());
    expect(inbox.filter((n) => n.data.type === "categorySuggestion.submitted").map((n) => n.userId)).toEqual([admin]);
  });

  test("refuses too short / too long names and a duplicate open suggestion", async () => {
    const { t, amani } = await world();
    const me = as(t, amani.userId);
    await expect(me.mutation(api.categorySuggestions.suggest, { name: "a" })).rejects.toThrow(/CATEGORY_SUGGESTION_INVALID/);
    await expect(me.mutation(api.categorySuggestions.suggest, { name: "x".repeat(41) })).rejects.toThrow(/CATEGORY_SUGGESTION_INVALID/);
    await me.mutation(api.categorySuggestions.suggest, { name: "Wigs" });
    await expect(me.mutation(api.categorySuggestions.suggest, { name: " wigs " })).rejects.toThrow(/CATEGORY_SUGGESTION_DUPLICATE/);
  });

  test("is rate limited per shop", async () => {
    const { t, amani } = await world();
    const me = as(t, amani.userId);
    for (const name of ["One", "Two", "Three"]) await me.mutation(api.categorySuggestions.suggest, { name });
    await expect(me.mutation(api.categorySuggestions.suggest, { name: "Four" })).rejects.toThrow(/CATEGORY_SUGGESTION_RATE_LIMITED/);
  });

  test("needs a signed-in seller with a shop", async () => {
    const { t } = await world();
    await expect(t.mutation(api.categorySuggestions.suggest, { name: "Wigs" })).rejects.toThrow(/NOT_AUTHENTICATED/);
  });
});

describe("admin.categorySuggestions", () => {
  test("lists and marks handled, logged; sellers can't", async () => {
    const { t, admin, amani } = await world();
    await as(t, amani.userId).mutation(api.categorySuggestions.suggest, { name: "Wigs" });
    const list = await as(t, admin).query(api.admin.categorySuggestions.list, { paginationOpts: { numItems: 10, cursor: null }, status: "new" });
    expect(list.page).toHaveLength(1);
    expect(list.page[0]).toMatchObject({ name: "Wigs", shopName: "Chez Amani", status: "new" });
    await as(t, admin).mutation(api.admin.categorySuggestions.decide, { suggestionId: list.page[0]._id, status: "done" });
    const after = await as(t, admin).query(api.admin.categorySuggestions.list, { paginationOpts: { numItems: 10, cursor: null }, status: "new" });
    expect(after.page).toHaveLength(0);
    const logs = await t.run((ctx) => ctx.db.query("auditLogs").collect());
    expect(logs.some((l) => l.action === "categorySuggestion.done")).toBe(true);
    await expect(
      as(t, amani.userId).query(api.admin.categorySuggestions.list, { paginationOpts: { numItems: 10, cursor: null } }),
    ).rejects.toThrow(/FORBIDDEN/);
  });
});
