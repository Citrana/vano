"use client"

import { cn } from "cn"

/**
 * One row of single-choice filter pills (All, Paid, …) for a list whose
 * choice lives in the address (`useTableState`). `count` is optional.
 */
export function FilterPills<Value extends string>({
  label,
  values,
  selected,
  onSelect,
  labelOf,
  count,
}: {
  label: string
  values: readonly Value[]
  selected: Value
  onSelect: (value: Value) => void
  labelOf: (value: Value) => string
  count?: (value: Value) => number
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {values.map((value) => (
        <button
          key={value}
          type="button"
          aria-pressed={selected === value}
          onClick={() => onSelect(value)}
          className={cn("focus-ring inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-sm md:min-h-9", selected === value ? "chip-selected" : "bg-card")}
        >
          {labelOf(value)}
          {count ? <span className="tabular-nums opacity-70">{count(value)}</span> : null}
        </button>
      ))}
    </div>
  )
}
