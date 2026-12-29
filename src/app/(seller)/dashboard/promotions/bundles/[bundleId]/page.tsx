"use client"

import { useParams } from "next/navigation"
import { BundleEditorPage } from "@/features/bundles/bundle-editor-page"

export default function EditBundlePage() {
  const { bundleId } = useParams<{ bundleId: string }>()
  return <BundleEditorPage bundleId={bundleId} />
}
