import { FREE_TEMPLATE, TEMPLATE_IDS, type TemplateId } from "./registry";

/**
 * Which templates sellers may choose (CLAUDE.md "Shop templates"). An admin can
 * switch a template off for sellers; it stays in the public gallery, shops that
 * already use it keep it, and support / admin approval can still assign it.
 * Pure rules shared by the server and the pickers.
 */

/** The templates an admin can switch off: every one but the free Classic. */
export const TOGGLEABLE_TEMPLATES: readonly TemplateId[] = TEMPLATE_IDS.filter((id) => id !== FREE_TEMPLATE);

/** Whether sellers may pick `id` (Classic always). */
export function isTemplateAvailable(disabled: readonly TemplateId[], id: TemplateId): boolean {
  return id === FREE_TEMPLATE || !disabled.includes(id);
}

/** Whether a shop whose live template is `live` may pick `id`: available, or the one it already has. */
export function canChooseTemplate(disabled: readonly TemplateId[], live: TemplateId, id: TemplateId): boolean {
  return id === live || isTemplateAvailable(disabled, id);
}

/** The ids a shop can choose now. */
export function chooseableTemplates(disabled: readonly TemplateId[], live: TemplateId): TemplateId[] {
  return TEMPLATE_IDS.filter((id) => canChooseTemplate(disabled, live, id));
}

/** The new disabled list after switching `id`. */
export function withAvailability(disabled: readonly TemplateId[], id: TemplateId, available: boolean): TemplateId[] {
  const rest = disabled.filter((d) => d !== id);
  return available ? rest : [...rest, id];
}

/** Turning off the last enabled switchable template is refused. */
export function availabilityProblem(next: readonly TemplateId[]): "last_enabled" | null {
  return TOGGLEABLE_TEMPLATES.every((id) => next.includes(id)) ? "last_enabled" : null;
}
