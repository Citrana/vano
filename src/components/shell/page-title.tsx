import { ArrowLeftIcon } from "lucide-react"
import Link from "next/link"
import type { ReactNode } from "react"
import { buttonVariants } from "@/components/ui/button"

/** Page heading with an optional back link and an optional action on the right. */
export function PageTitle({
  title,
  backHref,
  backLabel,
  action,
  subtitle,
}: {
  title: string
  backHref?: string
  backLabel?: string
  action?: ReactNode
  /** A short line under the title. */
  subtitle?: string
}) {
  return (
    <div className="mb-5 flex items-center gap-2">
      {backHref ? (
        <Link href={backHref} className={buttonVariants({ variant: "ghost", size: "icon" })} aria-label={backLabel}>
          <ArrowLeftIcon />
        </Link>
      ) : null}
      <div className="min-w-0 flex-1">
        <h1 className="font-heading text-2xl font-bold tracking-tight">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p> : null}
      </div>
      {action}
    </div>
  )
}
