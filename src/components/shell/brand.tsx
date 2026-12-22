import Link from "next/link"
import { cn } from "cn"
import { BRAND_DOT, BRAND_WORDMARK } from "../../../convex/lib/brand"

/** Wordmark link. Focus ring only for keyboard users (focus-visible). */
export function Brand({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={cn("rounded-md font-heading text-2xl font-extrabold tracking-tight text-foreground focus-ring", className)}>
      {BRAND_WORDMARK}<span className="text-coral">{BRAND_DOT}</span>
    </Link>
  )
}
