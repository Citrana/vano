import { FREE_TEMPLATE, type TemplateId } from "./registry";

/**
 * Template switches that Shopvano admins approve (CLAUDE.md "Shop templates",
 * "Switching and review"). Pure rules shared by the server and the editor.
 */

/** How long an approved switch can be undone by the shop. */
export const TEMPLATE_REVERT_DAYS = 7;

/** What decides whether a switch must be reviewed, for one shop. */
export type TemplateReview = {
  /** The admin setting (on by default). */
  approvalOn: boolean;
  /** A new shop that hasn't published yet: its first template is instant. */
  firstTemplateOpen: boolean;
  /** The plan includes `allTemplates`. */
  templatesEntitled: boolean;
};

/**
 * Whether switching the live template `from` → `to` is a request. Going to
 * Classic without the `allTemplates` plan is instant: the shop is leaving a
 * template it couldn't pick again, so there is nothing to review.
 */
export function needsTemplateReview(review: TemplateReview, from: TemplateId, to: TemplateId): boolean {
  if (from === to || !review.approvalOn || review.firstTemplateOpen) return false;
  return !(to === FREE_TEMPLATE && !review.templatesEntitled);
}

/** The look with `template` as its template, nothing else changed (Classic is stored as none). */
export function withLiveTemplate<L extends { template?: TemplateId }>(look: L, template: TemplateId): L {
  const next = { ...look };
  if (template === FREE_TEMPLATE) delete next.template;
  else next.template = template;
  return next;
}
