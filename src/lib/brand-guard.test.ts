// @vitest-environment node
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { expect, test } from "vitest";

/**
 * The product name is written once, in `convex/lib/brand.ts` (CLAUDE.md
 * "Brand"). Texts use `{brand}` / `{domain}`; code imports the constants.
 * This test fails when the name is typed again in code or messages.
 * Comments, tests, the slug / brand-name lists and internal storage keys
 * (`vano.…`) are fine.
 */
const ROOT = join(__dirname, "../..");
const ALLOWED = new Set([
  "convex/lib/brand.ts",
  "convex/lib/slug.ts", // reserved words
  "convex/lib/protectedNames.ts", // flagged brand names
]);
const NAME = /\b(Shopvano|Vano)\b|shopvano\.com|vano\.app/;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    if (entry === "node_modules" || entry === "_generated" || entry.startsWith(".")) return [];
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return files(path);
    return /\.(ts|tsx|json)$/.test(entry) && !/\.test\.tsx?$/.test(entry) ? [path] : [];
  });
}

const stripComments = (code: string) => code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

test("the product name is not hard-coded in messages, src or convex", () => {
  const found: string[] = [];
  for (const dir of ["messages", "src", "convex"]) {
    for (const path of files(join(ROOT, dir))) {
      const name = relative(ROOT, path);
      if (ALLOWED.has(name)) continue;
      const text = name.endsWith(".json") ? readFileSync(path, "utf8") : stripComments(readFileSync(path, "utf8"));
      if (NAME.test(text)) found.push(name);
    }
  }
  expect(found).toEqual([]);
});
