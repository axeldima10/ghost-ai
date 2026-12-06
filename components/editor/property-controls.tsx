"use client"

import {
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react"

import { useTranslations } from "next-intl"

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { nodePalette } from "@/lib/node-colors"
import { cn } from "@/lib/utils"
import { NODE_COLOR_NAMES, type NodeColor } from "@/types/canvas"

/**
 * Building blocks of the properties panel (spec 39): `kicker` sections,
 * segmented radio groups with an icon and a tooltip per option, the palette
 * swatches, icon action buttons and one-line text fields.
 *
 * Pressing a control with the mouse keeps the focus where it was (the
 * canvas), so the panel never steals it; keyboard users reach every control
 * with Tab and move inside a group with the arrow keys.
 */

/** Keeps a mouse press from moving the focus onto the control. */
function keepFocus(event: MouseEvent) {
  event.preventDefault()
}

export function PropertySection({
  title,
  children,
  className,
}: {
  title: string
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cn("flex flex-col gap-1.5", className)}>
      <h3 className="kicker">{title}</h3>
      {children}
    </section>
  )
}

/** Index offset per radio-group navigation key; Home/End handled apart. */
const STEP_KEYS: Record<string, number> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
}

/**
 * The radio-group keyboard pattern (kept from the former color toolbar):
 * one tab stop (the checked option, else the first), arrow keys, Home and
 * End move the focus and pick the option, wrapping around.
 */
function useRovingRadio(count: number, checkedIndex: number, pick: (index: number) => void) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const tabStop = checkedIndex === -1 ? 0 : checkedIndex

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    let next: number
    if (event.key === "Home") next = 0
    else if (event.key === "End") next = count - 1
    else if (event.key in STEP_KEYS) {
      next = (tabStop + STEP_KEYS[event.key] + count) % count
    } else return
    event.preventDefault()
    refs.current[next]?.focus()
    if (next !== checkedIndex) pick(next)
  }

  return {
    onKeyDown,
    tabIndexOf: (index: number) => (index === tabStop ? 0 : -1),
    refOf: (index: number) => (element: HTMLButtonElement | null) => {
      refs.current[index] = element
    },
  }
}

export interface SegmentOption<V extends string> {
  value: V
  /** Accessible name and tooltip. */
  label: string
  icon: ReactNode
}

const segmentClass =
  "flex h-8 min-w-0 flex-1 cursor-pointer items-center justify-center rounded-lg text-copy-secondary outline-none transition-colors duration-(--duration-fast) hover:bg-subtle hover:text-copy-primary focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:bg-accent-dim aria-checked:text-brand-ink disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"

/**
 * A segmented control: a radio group of icon buttons, each with a tooltip.
 * `value` undefined (a mixed selection) checks nothing.
 */
export function SegmentedControl<V extends string>({
  label,
  options,
  value,
  onChange,
  disabled = false,
}: {
  label: string
  options: readonly SegmentOption<V>[]
  value: V | undefined
  onChange: (value: V) => void
  disabled?: boolean
}) {
  const checkedIndex = options.findIndex((option) => option.value === value)
  const radio = useRovingRadio(options.length, checkedIndex, (index) =>
    onChange(options[index].value),
  )
  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled || undefined}
      onKeyDown={disabled ? undefined : radio.onKeyDown}
      className="flex gap-0.5 rounded-xl border border-surface-border bg-elevated/50 p-0.5"
    >
      {options.map((option, index) => {
        const checked = index === checkedIndex
        return (
          <Tooltip key={option.value}>
            <TooltipTrigger
              render={
                <button
                  ref={radio.refOf(index)}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  aria-label={option.label}
                  tabIndex={radio.tabIndexOf(index)}
                  disabled={disabled}
                  onMouseDown={keepFocus}
                  onClick={() => {
                    if (!checked) onChange(option.value)
                  }}
                  className={segmentClass}
                />
              }
            >
              {option.icon}
            </TooltipTrigger>
            <TooltipContent side="bottom">{option.label}</TooltipContent>
          </Tooltip>
        )
      })}
    </div>
  )
}

/**
 * The 8 palette swatches in the current theme's colors (fill, stroke ring,
 * a dot of the text color), as a radio group. `value` undefined checks none.
 */
export function PaletteSwatches({
  value,
  onChange,
  disabled = false,
}: {
  value: NodeColor | undefined
  onChange: (color: NodeColor) => void
  disabled?: boolean
}) {
  const t = useTranslations("canvas.colors")
  const checkedIndex = value === undefined ? -1 : NODE_COLOR_NAMES.indexOf(value)
  const radio = useRovingRadio(NODE_COLOR_NAMES.length, checkedIndex, (index) =>
    onChange(NODE_COLOR_NAMES[index]),
  )
  return (
    <div
      role="radiogroup"
      aria-label={t("label")}
      aria-disabled={disabled || undefined}
      onKeyDown={disabled ? undefined : radio.onKeyDown}
      // One row: eight swatches spread over the panel's width.
      className="grid grid-cols-8 justify-items-center py-0.5"
    >
      {NODE_COLOR_NAMES.map((color, index) => {
        const checked = index === checkedIndex
        const palette = nodePalette(color)
        const name = t(`names.${color}`)
        return (
          <Tooltip key={color}>
            <TooltipTrigger
              render={
                <button
                  ref={radio.refOf(index)}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  aria-label={name}
                  tabIndex={radio.tabIndexOf(index)}
                  disabled={disabled}
                  onMouseDown={keepFocus}
                  onClick={() => {
                    if (!checked) onChange(color)
                  }}
                  style={
                    {
                      "--swatch-fill": palette.fill,
                      "--swatch-stroke": palette.stroke,
                      "--swatch-text": palette.text,
                    } as CSSProperties
                  }
                  className={cn(
                    "flex size-6 cursor-pointer items-center justify-center rounded-full border border-(--swatch-stroke) bg-(--swatch-fill) transition-shadow outline-none disabled:cursor-not-allowed disabled:opacity-40",
                    "hover:shadow-[0_0_0_1px_var(--swatch-stroke),0_0_6px_-1px_var(--swatch-stroke)]",
                    "focus-visible:shadow-[0_0_0_1px_var(--swatch-stroke),0_0_6px_-1px_var(--swatch-stroke)]",
                    checked &&
                      "shadow-[0_0_0_2px_var(--bg-surface),0_0_0_3.5px_var(--swatch-stroke)] hover:shadow-[0_0_0_2px_var(--bg-surface),0_0_0_3.5px_var(--swatch-stroke),0_0_8px_0_var(--swatch-stroke)]",
                  )}
                />
              }
            >
              <span aria-hidden className="size-2 rounded-full bg-(--swatch-text)" />
            </TooltipTrigger>
            <TooltipContent side="bottom">{name}</TooltipContent>
          </Tooltip>
        )
      })}
    </div>
  )
}

/** An icon button with a tooltip; `pressed` makes it a toggle. */
export function PropertyButton({
  label,
  hint,
  icon,
  onClick,
  pressed,
  disabled = false,
  tone = "default",
}: {
  label: string
  /** Tooltip text when it says more than the label (a shortcut). */
  hint?: string
  icon: ReactNode
  onClick: () => void
  pressed?: boolean
  disabled?: boolean
  tone?: "default" | "danger"
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-label={label}
            aria-pressed={pressed}
            disabled={disabled}
            onMouseDown={keepFocus}
            onClick={onClick}
            className={cn(
              segmentClass,
              "aria-pressed:bg-accent-dim aria-pressed:text-brand-ink",
              tone === "danger" && "hover:bg-error-soft hover:text-error",
            )}
          />
        }
      >
        {icon}
      </TooltipTrigger>
      <TooltipContent side="bottom">{hint ?? label}</TooltipContent>
    </Tooltip>
  )
}

export const fieldClass =
  "h-8 w-full min-w-0 rounded-xl border border-surface-border bg-elevated/70 px-2.5 text-sm text-copy-primary transition-colors outline-none placeholder:text-copy-faint focus-visible:border-brand focus-visible:ring-3 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-50"

/**
 * A one-line text field that applies its text on Enter or when it loses
 * the focus (one undo step per edit, not per keystroke); Escape restores
 * the current value. Shows `placeholder` (e.g. "Mixed") when empty.
 */
export function PropertyTextField({
  label,
  value,
  placeholder,
  maxLength,
  onCommit,
  disabled = false,
  mono = false,
}: {
  label: string
  value: string
  placeholder: string
  maxLength: number
  onCommit: (text: string) => void
  disabled?: boolean
  mono?: boolean
}) {
  // The text being typed; null while the field shows the stored value.
  const [draft, setDraft] = useState<string | null>(null)

  function commit() {
    if (draft !== null && draft !== value) onCommit(draft)
    setDraft(null)
  }

  return (
    <input
      type="text"
      aria-label={label}
      value={draft ?? value}
      placeholder={placeholder}
      maxLength={maxLength}
      disabled={disabled}
      autoComplete="off"
      spellCheck={false}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter" && !event.nativeEvent.isComposing) {
          event.preventDefault()
          commit()
        } else if (event.key === "Escape") {
          event.preventDefault()
          event.stopPropagation()
          setDraft(null)
        }
      }}
      className={cn(fieldClass, mono && "font-mono text-xs")}
    />
  )
}
