import type { SVGProps } from "react"

/**
 * The two-line "Shop by Category" menu icon Metro needs (lucide has none). `currentColor`, sized by the caller.
 */

function Svg(props: SVGProps<SVGSVGElement>) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden {...props} />
}

/** Two horizontal lines (the category menu trigger). */
export function MenuLinesIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Svg {...props}>
      <path d="M4 9h16M4 15h16" />
    </Svg>
  )
}

export { SOCIAL_ICON } from "../social-icons"
