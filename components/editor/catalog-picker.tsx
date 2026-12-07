"use client"

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react"

import { ChevronDown } from "lucide-react"

import { fieldClass } from "@/components/editor/property-controls"
import { cn } from "@/lib/utils"

export interface CatalogOption {
  id: string
  label: string
  /** A smaller second line (the kind under a technology). */
  detail?: string
  icon?: ReactNode
}

export interface CatalogPickerProps {
  /** Accessible name of the field. */
  label: string
  /** What the field shows while closed: the current value, if any. */
  current: { label: string; icon?: ReactNode } | null
  /** Shown while closed with no current value ("Mixed", "No technology"). */
  emptyText: string
  placeholder: string
  /** The options for a search (all of them for an empty one). */
  search: (query: string) => readonly CatalogOption[]
  onPick: (option: CatalogOption) => void
  /**
   * Free text is allowed: Enter with text that matches no option, or the
   * "use this text" row, calls this.
   */
  onFreeText?: (text: string) => void
  /** Label of the "use this text" row. */
  freeTextLabel?: (text: string) => string
  /** Shown when nothing matches. */
  noResults: (query: string) => string
  maxLength?: number
  disabled?: boolean
}

/** The list never grows past this many rows; searching narrows it. */
const MAX_ROWS = 60

/**
 * A searchable picker that opens in place (an ARIA combobox with a listbox
 * under the field, inside the panel; no dropdown layer). Closed, the field
 * shows the current value; a click, typing or ArrowDown opens the list, typing filters it,
 * arrow keys move, Enter picks (or uses the typed text when free text is
 * allowed), Escape closes without changing anything.
 */
export function CatalogPicker({
  label,
  current,
  emptyText,
  placeholder,
  search,
  onPick,
  onFreeText,
  freeTextLabel,
  noResults,
  maxLength,
  disabled = false,
}: CatalogPickerProps) {
  const listId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  // The search text; null while the picker is closed.
  const [query, setQuery] = useState<string | null>(null)
  const [active, setActive] = useState(0)
  const isOpen = query !== null

  const text = query?.trim() ?? ""
  const options = isOpen ? search(text).slice(0, MAX_ROWS) : []
  const exact = options.some((option) => option.label.toLowerCase() === text.toLowerCase())
  const freeTextRow = onFreeText && text !== "" && !exact
  const rowCount = options.length + (freeTextRow ? 1 : 0)
  const activeIndex = Math.min(active, Math.max(rowCount - 1, 0))

  function open() {
    if (disabled || isOpen) return
    setQuery("")
    setActive(0)
  }

  function close() {
    setQuery(null)
  }

  function choose(index: number) {
    if (index < options.length) onPick(options[index])
    else if (freeTextRow) onFreeText(text)
    close()
    inputRef.current?.blur()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!isOpen) {
      if (event.key === "ArrowDown" || event.key === "Enter") {
        event.preventDefault()
        open()
      }
      return
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault()
      if (rowCount === 0) return
      const step = event.key === "ArrowDown" ? 1 : -1
      setActive((activeIndex + step + rowCount) % rowCount)
    } else if (event.key === "Enter" && !event.nativeEvent.isComposing) {
      event.preventDefault()
      if (rowCount > 0) choose(activeIndex)
      else if (onFreeText && text) choose(options.length)
    } else if (event.key === "Escape") {
      event.preventDefault()
      event.stopPropagation()
      close()
    }
  }

  const optionId = (index: number) => `${listId}-${index}`

  return (
    <div className="flex flex-col gap-1">
      <div className="relative">
        {!isOpen && current?.icon ? (
          <span
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-2.5 flex -translate-y-1/2 text-copy-secondary [&_svg]:size-4"
          >
            {current.icon}
          </span>
        ) : null}
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label={label}
          aria-expanded={isOpen}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={isOpen && rowCount > 0 ? optionId(activeIndex) : undefined}
          value={isOpen ? query : (current?.label ?? "")}
          placeholder={isOpen ? placeholder : emptyText}
          maxLength={maxLength}
          disabled={disabled}
          autoComplete="off"
          spellCheck={false}
          // Tabbing in leaves the list closed; typing replaces the shown value.
          onFocus={(event) => event.target.select()}
          onClick={open}
          onBlur={close}
          onChange={(event) => {
            setQuery(event.target.value)
            setActive(0)
          }}
          onKeyDown={handleKeyDown}
          className={cn(
            fieldClass,
            "pr-7",
            !isOpen && current?.icon && "pl-8",
            !isOpen && "cursor-pointer",
          )}
        />
        <ChevronDown
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-2 size-4 -translate-y-1/2 text-copy-muted"
        />
      </div>
      <ul
        id={listId}
        role="listbox"
        aria-label={label}
        hidden={!isOpen}
        className="scrollbar-thin max-h-56 overflow-y-auto rounded-xl border border-surface-border bg-elevated/70 p-1"
      >
        {options.map((option, index) => (
          <li
            key={option.id}
            id={optionId(index)}
            role="option"
            aria-selected={index === activeIndex}
            // Keep the focus in the field: blur would close the list first.
            onMouseDown={(event) => event.preventDefault()}
            onMouseEnter={() => setActive(index)}
            onClick={() => choose(index)}
            className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-copy-secondary aria-selected:bg-subtle aria-selected:text-copy-primary"
          >
            {option.icon ? (
              <span aria-hidden className="flex shrink-0 [&_svg]:size-4">
                {option.icon}
              </span>
            ) : null}
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate">{option.label}</span>
              {option.detail ? (
                <span className="block truncate text-xs text-copy-muted">{option.detail}</span>
              ) : null}
            </span>
          </li>
        ))}
        {freeTextRow ? (
          <li
            id={optionId(options.length)}
            role="option"
            aria-selected={activeIndex === options.length}
            onMouseDown={(event) => event.preventDefault()}
            onMouseEnter={() => setActive(options.length)}
            onClick={() => choose(options.length)}
            className="cursor-pointer truncate rounded-lg px-2 py-1.5 text-sm text-copy-secondary aria-selected:bg-subtle aria-selected:text-copy-primary"
          >
            {freeTextLabel?.(text) ?? text}
          </li>
        ) : null}
        {rowCount === 0 ? (
          <li role="presentation" className="px-2 py-3 text-center text-xs text-copy-muted">
            {noResults(text)}
          </li>
        ) : null}
      </ul>
    </div>
  )
}
