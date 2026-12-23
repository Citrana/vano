/**
 * Rules for a seller's "Suggest a category" request (CLAUDE.md
 * "Categories"). Pure: the dialog and `categorySuggestions.suggest` share it.
 */
export const SUGGESTION_NAME_MIN = 2;
export const SUGGESTION_NAME_MAX = 40;
export const SUGGESTION_NOTE_MAX = 300;

export const SUGGESTION_STATUSES = ["new", "done", "declined"] as const;
export type SuggestionStatus = (typeof SUGGESTION_STATUSES)[number];

/** Trimmed, inner spaces collapsed. */
export function cleanSuggestionName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

/** The duplicate-check key: lower case, accents kept. */
export function suggestionKey(name: string): string {
  return cleanSuggestionName(name).toLowerCase();
}

export function suggestionNameProblem(name: string): "length" | null {
  return name.length < SUGGESTION_NAME_MIN || name.length > SUGGESTION_NAME_MAX ? "length" : null;
}
