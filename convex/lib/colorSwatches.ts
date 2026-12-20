import { colorBackground } from "./colors";

/**
 * The dot background for a stored colour (a key from `colors.ts`), or
 * null for anything else. Kept as the one import the shop components use.
 */
export function colorSwatch(key: string): string | null {
  return colorBackground(key);
}
