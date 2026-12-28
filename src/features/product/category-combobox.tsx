"use client"

import { CheckIcon, ChevronDownIcon, SearchIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useId, useMemo, useRef, useState } from "react"
import { cn } from "cn"
import { CATEGORY_KEYS, type Category } from "../../../convex/lib/catalog"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { filterCategoryGroups } from "./category-search"

/**
 * The product form's category picker (CLAUDE.md "Categories"): one fixed,
 * grouped list read from the central catalogue. Type to filter (no free
 * text: only a listed category can be chosen), arrows + Enter, Escape closes.
 * "Suggest a category" sits at the foot for what's missing.
 */
export function CategoryCombobox({
  id,
  value,
  onChange,
  onSuggest,
  invalid,
  describedBy,
}: {
  id: string
  value: Category | ""
  onChange: (next: Category) => void
  onSuggest: () => void
  invalid?: boolean
  describedBy?: string
}) {
  const t = useTranslations("ProductForm")
  const tc = useTranslations("Categories")
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [active, setActive] = useState(0)
  const listId = useId()
  const listRef = useRef<HTMLDivElement>(null)

  const groups = useMemo(
    () => filterCategoryGroups(query, (key) => tc(key), (key) => tc(`groups.${key}`)),
    [query, tc],
  )
  const flat = useMemo(() => groups.flatMap((g) => g.categories), [groups])
  const activeKey = flat[Math.min(active, flat.length - 1)]?.key

  function choose(key: Category) {
    onChange(key)
    setOpen(false)
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault()
      if (flat.length === 0) return
      const next = (Math.min(active, flat.length - 1) + (event.key === "ArrowDown" ? 1 : -1) + flat.length) % flat.length
      setActive(next)
      requestAnimationFrame(() => listRef.current?.querySelector(`[data-key="${flat[next].key}"]`)?.scrollIntoView({ block: "nearest" }))
    } else if (event.key === "Enter") {
      event.preventDefault()
      if (activeKey) choose(activeKey)
    }
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) {
          setQuery("")
          setActive(value ? CATEGORY_KEYS.indexOf(value) : 0)
        }
      }}
    >
      <PopoverTrigger
        id={id}
        type="button"
        aria-invalid={invalid}
        aria-describedby={describedBy}
        aria-haspopup="listbox"
        className={cn(
          "flex h-11 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-card px-3 py-1 text-left text-base transition-colors outline-none focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring aria-invalid:border-destructive md:h-9 md:text-sm",
          !value && "text-muted-foreground",
        )}
      >
        <span className="truncate">{value ? tc(value) : t("chooseCategory")}</span>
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
            aria-activedescendant={activeKey ? `${listId}-${activeKey}` : undefined}
            aria-label={t("categorySearch")}
            autoComplete="off"
            value={query}
            placeholder={t("categorySearch")}
            onChange={(event) => {
              setQuery(event.target.value)
              setActive(0)
            }}
            onKeyDown={onKeyDown}
            className="h-10 min-w-0 flex-1 bg-transparent text-base outline-none md:h-9 md:text-sm"
          />
        </div>
        <div ref={listRef} id={listId} role="listbox" aria-label={t("category")} className="flex max-h-64 flex-col gap-1 overflow-y-auto">
          {groups.length === 0 ? (
            <p className="px-2 py-3 text-sm text-muted-foreground">{t("categoryNone", { query: query.trim() })}</p>
          ) : (
            groups.map((group) => (
              <div key={group.key} role="group" aria-label={group.label} className="flex flex-col">
                <p className="px-2 pt-2 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{group.label}</p>
                {group.categories.map((c) => (
                  <button
                    key={c.key}
                    id={`${listId}-${c.key}`}
                    data-key={c.key}
                    type="button"
                    role="option"
                    aria-selected={c.key === value}
                    onClick={() => choose(c.key)}
                    onMouseMove={() => setActive(flat.findIndex((f) => f.key === c.key))}
                    className={cn(
                      "flex min-h-11 items-center justify-between gap-2 rounded-md px-2 text-left text-sm md:min-h-9",
                      c.key === activeKey && "bg-muted",
                    )}
                  >
                    {c.label}
                    {c.key === value ? <CheckIcon className="size-4" aria-hidden /> : null}
                  </button>
                ))}
              </div>
            ))
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            setOpen(false)
            onSuggest()
          }}
          className="mt-1 min-h-11 rounded-md border-t px-2 text-left text-sm font-medium underline underline-offset-4 hover:no-underline md:min-h-9"
        >
          {t("suggestCategory")}
        </button>
      </PopoverContent>
    </Popover>
  )
}
