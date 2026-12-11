import { Open_Sans } from "next/font/google"

/**
 * Ember's font (open font licence, Google Fonts, self-hosted by next/font):
 * the original design's Open Sans, for titles and text. Not preloaded: it
 * downloads only on pages drawn with Ember. A font added while `next dev`
 * (Turbopack) is running only resolves after the dev server restarts.
 */
const openSans = Open_Sans({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-ember" })

/** Put on the template's root: defines the font variable and sets the font. */
export const EMBER_FONTS = `${openSans.variable} font-[family-name:var(--font-ember)]`

/** The original's page column (1140px with 15px gutters). */
export const EMBER_COLUMN = "mx-auto w-full max-w-[1140px] px-4"
