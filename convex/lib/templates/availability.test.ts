import { describe, expect, test } from "vitest";
import { availabilityProblem, canChooseTemplate, chooseableTemplates, isTemplateAvailable, TOGGLEABLE_TEMPLATES, withAvailability } from "./availability";

describe("template availability", () => {
  test("Classic is never switchable and always available", () => {
    expect(TOGGLEABLE_TEMPLATES).toEqual(["metro", "aura", "ember", "volt"]);
    expect(isTemplateAvailable(["metro"], "classic")).toBe(true);
    expect(isTemplateAvailable(["metro"], "metro")).toBe(false);
    expect(isTemplateAvailable([], "metro")).toBe(true);
  });

  test("a shop keeps choosing the template it is on", () => {
    expect(canChooseTemplate(["metro"], "metro", "metro")).toBe(true);
    expect(canChooseTemplate(["metro"], "classic", "metro")).toBe(false);
    expect(chooseableTemplates(["metro", "aura"], "aura")).toEqual(["classic", "aura", "ember", "volt"]);
  });

  test("withAvailability adds and removes without repeats", () => {
    expect(withAvailability([], "metro", false)).toEqual(["metro"]);
    expect(withAvailability(["metro"], "metro", false)).toEqual(["metro"]);
    expect(withAvailability(["metro", "aura"], "metro", true)).toEqual(["aura"]);
  });

  test("the last enabled template can't be switched off", () => {
    expect(availabilityProblem(["metro", "aura", "ember"])).toBeNull();
    expect(availabilityProblem(["metro", "aura", "ember", "volt"])).toBe("last_enabled");
  });
});
