import type { ReactNode } from "react"
import { SectionTabs } from "@/features/seller-nav/section-tabs"

export default function PromotionsLayout({ children }: { children: ReactNode }) {
  return <SectionTabs>{children}</SectionTabs>
}
