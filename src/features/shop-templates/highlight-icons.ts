import {
  ClockIcon,
  GiftIcon,
  HeartIcon,
  MapPinIcon,
  MessageCircleIcon,
  RotateCcwIcon,
  RulerIcon,
  ShieldCheckIcon,
  SparklesIcon,
  StarIcon,
  TagIcon,
  TruckIcon,
  type LucideIcon,
} from "lucide-react"
import type { HighlightIcon } from "../../../convex/lib/looks/highlights"

/** The icon drawn for each highlight icon id (convex/lib/looks/highlights.ts). */
export const HIGHLIGHT_ICON: Record<HighlightIcon, LucideIcon> = {
  truck: TruckIcon,
  shield: ShieldCheckIcon,
  returns: RotateCcwIcon,
  chat: MessageCircleIcon,
  clock: ClockIcon,
  pin: MapPinIcon,
  tag: TagIcon,
  sparkle: SparklesIcon,
  heart: HeartIcon,
  gift: GiftIcon,
  star: StarIcon,
  ruler: RulerIcon,
}
