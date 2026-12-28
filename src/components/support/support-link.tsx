import { MailIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { cn } from "cn"
import { buttonVariants } from "@/components/ui/button"
import { contactEmail, supportHref } from "@/features/marketing/shared/site-config"

/** Where the link sits: picks the prefilled subject (`Support.subject.<context>`). */
export type SupportContext = "help" | "footer" | "error" | "notFound" | "legal" | "dashboard" | "payments"

/**
 * The one "write to support" link (address from `site-config.ts`, subject
 * translated). Works in server and client components.
 * - `link`: inline underlined text (a 44px tap target on phones).
 * - `button`: the outline button used on the Help page.
 * `text`: "label" = "Contact support", "address" = the address itself.
 */
export function SupportLink({
  context,
  variant = "link",
  text = "label",
  icon = true,
  className,
}: {
  context: SupportContext
  variant?: "link" | "button"
  text?: "label" | "address"
  icon?: boolean
  className?: string
}) {
  const t = useTranslations("Support")
  return (
    <a
      href={supportHref(t(`subject.${context}`))}
      className={cn(
        variant === "button"
          ? buttonVariants({ variant: "outline", size: "lg" })
          : "focus-ring inline-flex min-h-11 items-center gap-2 text-sm font-medium underline underline-offset-4 hover:text-foreground md:min-h-8",
        className,
      )}
    >
      {icon ? <MailIcon className="size-4 shrink-0" aria-hidden /> : null}
      {text === "address" ? (
        <>
          <span className="sr-only">{t("emailLabel")}: </span>
          <span className="break-all">{contactEmail}</span>
        </>
      ) : (
        t("label")
      )}
    </a>
  )
}
