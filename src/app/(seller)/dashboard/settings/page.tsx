import { redirect } from "next/navigation"

/** The Settings menu item opens its first tab (the old Shop settings page). */
export default function SettingsIndex() {
  redirect("/dashboard/settings/shop")
}
