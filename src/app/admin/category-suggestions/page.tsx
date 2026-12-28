import { Suspense } from "react"
import { LoadingState } from "@/components/states/states"
import { CategorySuggestionsSection } from "@/features/admin/category-suggestions/category-suggestions-section"
import { RequirePermission } from "@/features/admin/shell/admin-gate"

export default function AdminCategorySuggestionsPage() {
  return (
    <RequirePermission permission="categorySuggestions.view">
      {/* The section reads its filters from the URL. */}
      <Suspense fallback={<LoadingState />}>
        <CategorySuggestionsSection />
      </Suspense>
    </RequirePermission>
  )
}
