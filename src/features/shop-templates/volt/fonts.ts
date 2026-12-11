import { Open_Sans, Roboto } from "next/font/google"

/**
 * Volt's fonts (open font licence, Google Fonts, self-hosted by next/font):
 * the original design's Open Sans for text and Roboto for titles, buttons
 * and the menu. Not preloaded: they download only on pages drawn with Volt.
 * A font added while `next dev` (Turbopack) is running only resolves after
 * the dev server restarts.
 */
const openSans = Open_Sans({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-volt" })
const roboto = Roboto({ subsets: ["latin"], weight: ["400", "500", "700"], display: "swap", preload: false, variable: "--font-volt-head" })

/** Put on the template's root: defines both font variables and sets the text font. */
export const VOLT_FONTS = `${openSans.variable} ${roboto.variable} font-[family-name:var(--font-volt)]`

/** Titles, buttons and the menu: Roboto. */
export const VOLT_HEAD = "font-[family-name:var(--font-volt-head)]"

/** The original's page column (Bootstrap's container: 1320px, 12px gutters). */
export const VOLT_COLUMN = "mx-auto w-full max-w-[1320px] px-3"
