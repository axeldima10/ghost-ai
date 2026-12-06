"use client"

import { useEffect, useLayoutEffect, useRef, type KeyboardEvent } from "react"

import { useTranslations } from "next-intl"

import {
  LABEL_BOX_SELECTOR,
  LABEL_SLOT_SELECTOR,
} from "@/components/editor/node-shape"
import { cn } from "@/lib/utils"

export interface NodeLabelProps {
  label: string
  /**
   * Shown in place of an empty label, as regular text (a component's kind
   * name), and as the placeholder while editing.
   */
  fallback?: string
  editing: boolean
  onChange: (label: string) => void
  onStopEditing: () => void
}

/**
 * Fits the textarea's height to its content so the (flex-centered) text stays
 * vertically centered in the node, capped at the height inside the shape's
 * label box (its height minus its insets).
 */
function fitTextarea(textarea: HTMLTextAreaElement) {
  const box = textarea.closest<HTMLElement>(LABEL_BOX_SELECTOR)
  let maxHeight = Number.POSITIVE_INFINITY
  if (box) {
    const style = getComputedStyle(box)
    maxHeight =
      box.clientHeight -
      parseFloat(style.paddingTop) -
      parseFloat(style.paddingBottom)
  }
  textarea.style.height = "0px"
  const contentHeight = textarea.scrollHeight
  textarea.style.height = `${Math.min(contentHeight, maxHeight)}px`
  textarea.style.overflowY = contentHeight > maxHeight ? "auto" : "hidden"
}

/**
 * Clamps the label to the lines that fit in its slot, with an ellipsis, and
 * puts the full text in a tooltip (`title`) when some of it is hidden. The
 * slot is a flex item that shrinks to the room left inside the shape, so the
 * clamp is lifted first to read how much room there is.
 */
function clampLabel(text: HTMLElement, label: string) {
  const slot = text.closest<HTMLElement>(LABEL_SLOT_SELECTOR)
  text.style.webkitLineClamp = "none"
  const lineHeight = parseFloat(getComputedStyle(text).lineHeight)
  if (!slot || !Number.isFinite(lineHeight) || lineHeight <= 0) return
  const fullLines = Math.round(text.scrollHeight / lineHeight)
  const lines = Math.max(1, Math.floor((slot.clientHeight + 1) / lineHeight))
  text.style.webkitLineClamp = String(lines)
  if (label && fullLines > lines) text.title = label
  else text.removeAttribute("title")
}

/**
 * A node's centered label, edited in place. At rest it shows the label, or a
 * faint placeholder when empty, balanced over its lines and clamped to the
 * room inside the shape (ellipsis, full text in a tooltip). While editing, an
 * auto-sized textarea with the same typography takes its place, centered on
 * both axes, so the text stays where it was. `nodrag` / `nopan` / `nowheel`
 * keep pointer and wheel input on the text from moving or zooming the canvas.
 */
export function NodeLabel({
  label,
  fallback,
  editing,
  onChange,
  onStopEditing,
}: NodeLabelProps) {
  const t = useTranslations("canvas.node")
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const textRef = useRef<HTMLParagraphElement>(null)

  // Focus and select everything when editing opens.
  useEffect(() => {
    if (!editing) return
    const textarea = textareaRef.current
    if (!textarea) return
    textarea.focus()
    textarea.select()
  }, [editing])

  // Refit on every change, including remote edits and node resizes.
  useLayoutEffect(() => {
    const textarea = textareaRef.current
    if (!editing || !textarea) return
    fitTextarea(textarea)
    const box = textarea.closest(LABEL_BOX_SELECTOR)
    if (!box) return
    const observer = new ResizeObserver(() => fitTextarea(textarea))
    observer.observe(box)
    return () => observer.disconnect()
  }, [editing, label])

  // Re-clamp on every change: label (also remote edits), node size (the
  // box) and font (the text itself resizes on the Sketch / Clean switch and
  // when the font file arrives). Clamping lands on the same size it started
  // from, so observing the text does not loop.
  useLayoutEffect(() => {
    const text = textRef.current
    if (editing || !text) return
    const shown = label || fallback || ""
    clampLabel(text, shown)
    const observer = new ResizeObserver(() => clampLabel(text, shown))
    observer.observe(text)
    const box = text.closest(LABEL_BOX_SELECTOR)
    if (box) observer.observe(box)
    return () => observer.disconnect()
  }, [editing, label, fallback])

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Escape, or Ctrl/Cmd+Enter, finishes editing; plain Enter is a new line.
    if (
      event.key === "Escape" ||
      (event.key === "Enter" && (event.metaKey || event.ctrlKey))
    ) {
      event.preventDefault()
      event.stopPropagation()
      onStopEditing()
    }
  }

  if (editing) {
    return (
      <textarea
        ref={textareaRef}
        value={label}
        placeholder={fallback ?? t("placeholder")}
        aria-label={t("label")}
        rows={1}
        spellCheck={false}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onStopEditing}
        onKeyDown={handleKeyDown}
        className="nodrag nopan nowheel block w-full resize-none overflow-hidden bg-transparent p-0 text-center wrap-break-word outline-none [scrollbar-width:none] placeholder:text-current placeholder:opacity-40"
      />
    )
  }

  return (
    <p
      ref={textRef}
      className={cn(
        "overflow-hidden whitespace-pre-wrap text-balance wrap-break-word select-none [-webkit-box-orient:vertical] [display:-webkit-box]",
        !label && !fallback && "opacity-40",
      )}
    >
      {label || fallback || t("placeholder")}
    </p>
  )
}
