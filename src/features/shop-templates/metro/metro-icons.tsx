import type { SVGProps } from "react"
import type { SocialNetwork } from "../../../../convex/lib/shopInfo"

/**
 * Small icons Metro needs that lucide doesn't have: generic glyphs for the
 * footer's social links (simple shapes, no brand artwork) and the two-line
 * "Shop by Category" menu icon. `currentColor`, sized by the caller.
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

function CameraGlyph(props: SVGProps<SVGSVGElement>) {
  return (
    <Svg {...props}>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.5" fill="currentColor" />
    </Svg>
  )
}

function LetterFGlyph(props: SVGProps<SVGSVGElement>) {
  return (
    <Svg {...props}>
      <path d="M15 4h-2.5A3.5 3.5 0 0 0 9 7.5V20M6 11h8" />
    </Svg>
  )
}

function NoteGlyph(props: SVGProps<SVGSVGElement>) {
  return (
    <Svg {...props}>
      <path d="M13 4v11.5a3.5 3.5 0 1 1-3.5-3.5M13 4c.5 2.5 2.5 4 5 4" />
    </Svg>
  )
}

export const SOCIAL_ICON: Record<SocialNetwork, (props: SVGProps<SVGSVGElement>) => React.JSX.Element> = {
  instagram: CameraGlyph,
  facebook: LetterFGlyph,
  tiktok: NoteGlyph,
}
