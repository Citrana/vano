import { DM_Sans, Poppins } from "next/font/google"

/**
 * Metro's fonts (open font licence, Google Fonts, self-hosted by
 * next/font): Poppins for titles, DM Sans for text. Not preloaded: they
 * download only on pages drawn with Metro. Set as CSS variables on the
 * template's root (`METRO_FONTS`) and used through `font-[family-name:…]`.
 * A font added while `next dev` (Turbopack) is running only resolves after
 * the dev server restarts.
 */
const poppins = Poppins({ weight: ["500", "600", "700"], subsets: ["latin"], display: "swap", preload: false, variable: "--font-metro-title" })
const dmSans = DM_Sans({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-metro-body" })

/** Put on the template's root: defines both font variables and sets the body font. */
export const METRO_FONTS = `${poppins.variable} ${dmSans.variable} font-[family-name:var(--font-metro-body)]`

/** Titles (headings, prices, buttons). */
export const METRO_TITLE = "font-[family-name:var(--font-metro-title)]"
