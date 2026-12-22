import type { Id } from "../../_generated/dataModel";
import type { Language } from "../catalog";
import type { CampaignBlock, CampaignContent, LanguageContent, Segment } from "./types";

/**
 * Pure campaign rules, shared by the admin form (Zod) and the server.
 * Limits live here only.
 */
export const SUBJECT_MAX = 150;
export const TEXT_BLOCK_MAX = 4000;
export const LABEL_MAX = 40;
export const ALT_MAX = 200;
export const URL_MAX = 2000;
export const BLOCKS_MAX = 12;
export const PICKED_MAX = 200;
/** Most recipients one campaign may have (the platform is small; keeps every job inside Convex limits). */
export const CAMPAIGN_MAX_RECIPIENTS = 1000;
export const INACTIVE_DAYS_MAX = 3650;
export const SCHEDULE_MAX_DAYS = 60;

export function isHttpsUrl(value: string): boolean {
  if (value.length > URL_MAX) return false;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

export type BlockProblem = "text" | "alt" | "label" | "url" | "link" | "tooMany";

export function blockProblem(block: CampaignBlock): BlockProblem | null {
  switch (block.type) {
    case "text": {
      const t = block.text.trim();
      return t === "" || t.length > TEXT_BLOCK_MAX ? "text" : null;
    }
    case "image": {
      const alt = block.alt.trim();
      if (alt === "" || alt.length > ALT_MAX) return "alt";
      if (block.link !== undefined && block.link !== "" && !isHttpsUrl(block.link)) return "link";
      return null;
    }
    case "button": {
      const label = block.label.trim();
      if (label === "" || label.length > LABEL_MAX) return "label";
      return isHttpsUrl(block.url) ? null : "url";
    }
  }
}

export type LanguageProblem = "subject" | "empty" | BlockProblem;

/** A language is "filled" when it has a subject or blocks; English must be complete, French is all or nothing. */
export function isFilled(content: LanguageContent): boolean {
  return content.subject.trim() !== "" || content.blocks.length > 0;
}

export function languageProblem(content: LanguageContent): LanguageProblem | null {
  const subject = content.subject.trim();
  if (subject === "" || subject.length > SUBJECT_MAX) return "subject";
  if (content.blocks.length === 0) return "empty";
  if (content.blocks.length > BLOCKS_MAX) return "tooMany";
  for (const block of content.blocks) {
    const problem = blockProblem(block);
    if (problem) return problem;
  }
  return null;
}

export function contentProblem(content: CampaignContent): { language: Language; problem: LanguageProblem } | null {
  const en = languageProblem(content.en);
  if (en) return { language: "en", problem: en };
  if (isFilled(content.fr)) {
    const fr = languageProblem(content.fr);
    if (fr) return { language: "fr", problem: fr };
  }
  return null;
}

/** The content a recipient gets: their language when written, else English. */
export function contentFor(content: CampaignContent, language: Language): { language: Language; content: LanguageContent } {
  if (language === "fr" && languageProblem(content.fr) === null) return { language: "fr", content: content.fr };
  return { language: "en", content: content.en };
}

export function segmentProblem(segment: Segment): boolean {
  if (segment.inactiveDays !== undefined) {
    if (!Number.isInteger(segment.inactiveDays) || segment.inactiveDays < 1 || segment.inactiveDays > INACTIVE_DAYS_MAX) return true;
  }
  if (segment.country !== undefined && !/^[A-Z]{2}$/.test(segment.country)) return true;
  if (segment.city !== undefined && (segment.city.trim() === "" || segment.city.length > 80)) return true;
  return false;
}

export function scheduleProblem(at: number, now: number): boolean {
  return at <= now || at > now + SCHEDULE_MAX_DAYS * 86_400_000;
}

/** Storage ids a campaign's content uses (for ownership and cleanup). */
export function imageIdsOf(content: CampaignContent): Id<"_storage">[] {
  const ids = new Set<Id<"_storage">>();
  for (const lang of [content.en, content.fr]) {
    for (const block of lang.blocks) if (block.type === "image") ids.add(block.storageId);
  }
  return [...ids];
}
