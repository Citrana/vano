import { Outfit } from "next/font/google"

/**
 * Aura's font (open font licence, Google Fonts, self-hosted by next/font):
 * Outfit, as the original template. Not preloaded: it downloads only on
 * pages drawn with Aura. A font added while `next dev` (Turbopack) is
 * running only resolves after the dev server restarts.
 */
const outfit = Outfit({ subsets: ["latin"], weight: ["400", "500", "600"], display: "swap", preload: false, variable: "--font-aura" })

/** Put on the template's root: defines the variable and sets the font (headings too). */
export const AURA_FONT = `${outfit.variable} font-[family-name:var(--font-aura)] [&_h1]:font-[family-name:var(--font-aura)] [&_h2]:font-[family-name:var(--font-aura)] [&_h3]:font-[family-name:var(--font-aura)]`
