import { useTranslations } from "next-intl"
import { isColorKey, type ColorKey } from "../../convex/lib/colors"

/** `Colors.<key>` in the current language; a value that isn't a key (an old recorded sale) shows as typed. */
export function useColorLabel() {
  const t = useTranslations("Colors")
  return (value: string) => (isColorKey(value) ? t(value as ColorKey) : value)
}
