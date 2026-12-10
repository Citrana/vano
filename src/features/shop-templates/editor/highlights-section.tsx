"use client"

import { ArrowDownIcon, ArrowUpIcon, PlusIcon, Trash2Icon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useId, useState } from "react"
import { cn } from "cn"
import {
  HIGHLIGHT_ICONS,
  HIGHLIGHT_TEXT_MAX,
  HIGHLIGHT_TITLE_MAX,
  HIGHLIGHTS_MAX,
  type Highlight,
  type HighlightIcon,
} from "../../../../convex/lib/looks/highlights"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { radioKeyDown } from "@/features/shop-looks/editor/choice-group"
import { moveItem } from "@/features/shop-looks/editor/section-state"
import type { LookEditorState } from "@/features/shop-looks/editor/use-look-editor"
import { HIGHLIGHT_ICON } from "../highlight-icons"

/** A tile being edited: its title may still be empty (then it isn't saved yet). */
type Row = { key: number; icon: HighlightIcon; title: string; text: string }

let nextKey = 0
const toRow = (h: Highlight): Row => ({ key: nextKey++, icon: h.icon, title: h.title, text: h.text ?? "" })

/**
 * The "Highlights" panel (CLAUDE.md "Shop templates"), for templates with
 * a trust strip: up to HIGHLIGHTS_MAX tiles the seller writes (delivery,
 * returns, how to order…), each an icon, a title and an optional line.
 * A tile is saved once it has a title; the strip hides when there are none.
 */
export function HighlightsSection({ editor, disabled }: { editor: LookEditorState; disabled: boolean }) {
  const t = useTranslations("ShopTemplates.highlights")
  const [rows, setRows] = useState<Row[]>(() => (editor.draft.overrides.highlights ?? []).map(toRow))

  const commit = (next: Row[]) => {
    setRows(next)
    const saved: Highlight[] = next
      .filter((r) => r.title.trim().length > 0)
      .map((r) => ({ icon: r.icon, title: r.title, ...(r.text.trim() ? { text: r.text } : {}) }))
    editor.setOverride("highlights", saved.length > 0 ? saved : undefined)
  }
  const patch = (key: number, value: Partial<Row>) => commit(rows.map((r) => (r.key === key ? { ...r, ...value } : r)))

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-muted-foreground">{t("intro")}</p>
      {rows.length === 0 ? <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">{t("empty")}</p> : null}
      <ol className="flex flex-col gap-4">
        {rows.map((row, index) => (
          <HighlightEditor
            key={row.key}
            row={row}
            index={index}
            count={rows.length}
            disabled={disabled}
            onChange={(value) => patch(row.key, value)}
            onMove={(to) => commit(moveItem(rows, index, to))}
            onRemove={() => commit(rows.filter((r) => r.key !== row.key))}
          />
        ))}
      </ol>
      <Button
        type="button"
        variant="outline"
        className="w-fit"
        disabled={disabled || rows.length >= HIGHLIGHTS_MAX}
        onClick={() => setRows([...rows, { key: nextKey++, icon: HIGHLIGHT_ICONS[rows.length % HIGHLIGHT_ICONS.length], title: "", text: "" }])}
      >
        <PlusIcon />
        {t("add")}
      </Button>
      {rows.length >= HIGHLIGHTS_MAX ? <p className="text-xs text-muted-foreground">{t("full", { max: HIGHLIGHTS_MAX })}</p> : null}
    </div>
  )
}

function HighlightEditor({
  row,
  index,
  count,
  disabled,
  onChange,
  onMove,
  onRemove,
}: {
  row: Row
  index: number
  count: number
  disabled: boolean
  onChange: (value: Partial<Row>) => void
  onMove: (to: number) => void
  onRemove: () => void
}) {
  const t = useTranslations("ShopTemplates.highlights")
  const id = useId()
  const iconIndex = HIGHLIGHT_ICONS.indexOf(row.icon)
  return (
    <li className="flex flex-col gap-4 rounded-xl border p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{t("tile", { index: index + 1 })}</h3>
        <div className="flex items-center gap-1">
          <Button type="button" variant="ghost" size="icon" aria-label={t("moveUp")} title={t("moveUp")} disabled={disabled || index === 0} onClick={() => onMove(index - 1)}>
            <ArrowUpIcon />
          </Button>
          <Button type="button" variant="ghost" size="icon" aria-label={t("moveDown")} title={t("moveDown")} disabled={disabled || index === count - 1} onClick={() => onMove(index + 1)}>
            <ArrowDownIcon />
          </Button>
          <Button type="button" variant="ghost" size="icon" aria-label={t("remove")} title={t("remove")} disabled={disabled} onClick={onRemove}>
            <Trash2Icon />
          </Button>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <span id={`${id}-icon`} className="text-sm font-medium">
          {t("icon")}
        </span>
        <div role="radiogroup" aria-labelledby={`${id}-icon`} className="flex flex-wrap gap-1.5">
          {HIGHLIGHT_ICONS.map((icon) => {
            const Icon = HIGHLIGHT_ICON[icon]
            const selected = icon === row.icon
            return (
              <button
                key={icon}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={t(`icons.${icon}`)}
                title={t(`icons.${icon}`)}
                tabIndex={selected ? 0 : -1}
                disabled={disabled}
                onClick={() => onChange({ icon })}
                onKeyDown={(e) => radioKeyDown(e, iconIndex, HIGHLIGHT_ICONS.length, (n) => onChange({ icon: HIGHLIGHT_ICONS[n] }))}
                className={cn(
                  "flex size-11 items-center justify-center rounded-md border transition-colors focus-ring",
                  selected ? "chip-selected" : "bg-card hover:bg-muted",
                )}
              >
                <Icon className="size-5" aria-hidden />
              </button>
            )
          })}
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-title`} required>
          {t("title")}
        </Label>
        <Input
          id={`${id}-title`}
          value={row.title}
          maxLength={HIGHLIGHT_TITLE_MAX}
          disabled={disabled}
          placeholder={t("titlePlaceholder")}
          onChange={(e) => onChange({ title: e.target.value })}
          aria-invalid={row.title.trim().length === 0 ? true : undefined}
        />
        {row.title.trim().length === 0 ? <p className="text-xs text-muted-foreground">{t("titleNeeded")}</p> : null}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-text`}>{t("text")}</Label>
        <Input
          id={`${id}-text`}
          value={row.text}
          maxLength={HIGHLIGHT_TEXT_MAX}
          disabled={disabled}
          placeholder={t("textPlaceholder")}
          onChange={(e) => onChange({ text: e.target.value })}
        />
      </div>
    </li>
  )
}
