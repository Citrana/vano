"use client"

import { CheckIcon, ChevronDownIcon, ImageIcon, SearchIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useId, useMemo, useRef, useState } from "react"
import { cn } from "cn"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import type { StockRow } from "./stock-columns"
import { matchesStock } from "./table-spec"

function Photo({ url }: { url: string | null | undefined }) {
  return (
    <span className="size-10 shrink-0 overflow-hidden rounded-sm bg-muted">
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- Convex storage URL
        <img src={url} alt="" className="size-full object-cover" />
      ) : (
        <span className="flex size-full items-center justify-center text-muted-foreground">
          <ImageIcon className="size-4" aria-hidden />
        </span>
      )}
    </span>
  )
}

/**
 * Searchable product picker for "Add stock": photo, name and what is left.
 * Type to filter (name or code), arrows + Enter, Escape closes.
 */
export function StockProductPicker({
  id,
  rows,
  value,
  onChange,
  disabled,
  invalid,
  describedBy,
}: {
  id: string
  rows: readonly StockRow[]
  value: string
  onChange: (next: string) => void
  disabled?: boolean
  invalid?: boolean
  describedBy?: string
}) {
  const t = useTranslations("Stock.add")
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [active, setActive] = useState(0)
  const listId = useId()
  const listRef = useRef<HTMLDivElement>(null)
  const selected = rows.find((r) => r._id === value)
  const shown = useMemo(() => rows.filter((r) => matchesStock(r, { search: query, category: "", status: "" })), [rows, query])
  const activeRow = shown[Math.min(active, shown.length - 1)]

  function choose(row: StockRow) {
    onChange(row._id)
    setOpen(false)
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault()
      if (shown.length === 0) return
      const next = (Math.min(active, shown.length - 1) + (event.key === "ArrowDown" ? 1 : -1) + shown.length) % shown.length
      setActive(next)
      requestAnimationFrame(() => listRef.current?.querySelector(`[data-id="${shown[next]._id}"]`)?.scrollIntoView({ block: "nearest" }))
    } else if (event.key === "Enter") {
      event.preventDefault()
      if (activeRow) choose(activeRow)
    }
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) {
          setQuery("")
          setActive(Math.max(0, rows.findIndex((r) => r._id === value)))
        }
      }}
    >
      <PopoverTrigger
        id={id}
        type="button"
        disabled={disabled}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        aria-haspopup="listbox"
        className={cn(
          "flex min-h-11 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-card px-3 py-1 text-left text-base transition-colors outline-none focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring disabled:opacity-50 aria-invalid:border-destructive md:text-sm",
          !selected && "text-muted-foreground",
        )}
      >
        {selected ? (
          <span className="flex min-w-0 items-center gap-2">
            <Photo url={selected.coverUrl} />
            <span className="truncate">{selected.name}</span>
          </span>
        ) : (
          <span className="truncate">{t("pick")}</span>
        )}
        <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--anchor-width) min-w-64 gap-2 p-2">
        <div className="flex items-center gap-2 rounded-md border border-input bg-card px-2">
          <SearchIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <input
            autoFocus
            type="text"
            role="combobox"
            aria-expanded
            aria-controls={listId}
            aria-activedescendant={activeRow ? `${listId}-${activeRow._id}` : undefined}
            aria-label={t("pickSearch")}
            autoComplete="off"
            value={query}
            placeholder={t("pickSearch")}
            onChange={(event) => {
              setQuery(event.target.value)
              setActive(0)
            }}
            onKeyDown={onKeyDown}
            className="h-10 min-w-0 flex-1 bg-transparent text-base outline-none md:h-9 md:text-sm"
          />
        </div>
        <div ref={listRef} id={listId} role="listbox" aria-label={t("product")} className="flex max-h-64 flex-col gap-1 overflow-y-auto">
          {shown.length === 0 ? (
            <p className="px-2 py-3 text-sm text-muted-foreground">{t("pickNone")}</p>
          ) : (
            shown.map((r) => (
              <button
                key={r._id}
                id={`${listId}-${r._id}`}
                data-id={r._id}
                type="button"
                role="option"
                aria-selected={r._id === value}
                onClick={() => choose(r)}
                onMouseMove={() => setActive(shown.findIndex((s) => s._id === r._id))}
                className={cn("flex min-h-14 items-center gap-3 rounded-md px-2 py-1 text-left text-sm", r._id === activeRow?._id && "bg-muted")}
              >
                <Photo url={r.coverUrl} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-medium">{r.name}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {r.left === null ? t("noCount") : t("current", { count: r.left })}
                  </span>
                </span>
                {r._id === value ? <CheckIcon className="size-4 shrink-0" aria-hidden /> : null}
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
