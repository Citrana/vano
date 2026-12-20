import { DemoBanner } from "@/features/marketing/demo/demo-banner"

/** Demo shop: the "this is a demo" bar above the Aura template's own pages. */
export default function DemoLayout({ children }: LayoutProps<"/demo">) {
  return (
    <>
      <DemoBanner />
      <div className="flex min-h-[70vh] flex-1 flex-col">{children}</div>
    </>
  )
}
