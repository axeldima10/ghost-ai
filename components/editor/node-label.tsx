"use client"

import { useEffect, useLayoutEffect, useRef, type KeyboardEvent } from "react"

import { cn } from "@/lib/utils"

const LABEL_PLACEHOLDER = "Label"

export interface NodeLabelProps {
  label: string
  editing: boolean
  onChange: (label: string) => void
  onStopEditing: () => void
}

/**
 * Fits the textarea's height to its content so the (flex-centered) text stays
 * vertically centered in the node, capped at the space inside the shape.
 */
function fitTextarea(textarea: HTMLTextAreaElement) {
  const shape = textarea.closest<HTMLElement>("[data-shape]")
  let maxHeight = Number.POSITIVE_INFINITY
  if (shape) {
    const style = getComputedStyle(shape)
    maxHeight =
      shape.clientHeight -
      parseFloat(style.paddingTop) -
      parseFloat(style.paddingBottom)
  }
  textarea.style.height = "0px"
  const contentHeight = textarea.scrollHeight
  textarea.style.height = `${Math.min(contentHeight, maxHeight)}px`
  textarea.style.overflowY = contentHeight > maxHeight ? "auto" : "hidden"
}

/**
 * A node's centered label, edited in place. At rest it shows the label, or a
 * faint placeholder when empty. While editing, an auto-sized textarea with
 * the same typography takes its place, centered on both axes, so the text
 * stays where it was. `nodrag` / `nopan` / `nowheel` keep pointer and wheel
 * input on the text from moving or zooming the canvas.
 */
export function NodeLabel({
  label,
  editing,
  onChange,
  onStopEditing,
}: NodeLabelProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)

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
    const shape = textarea.closest("[data-shape]")
    if (!shape) return
    const observer = new ResizeObserver(() => fitTextarea(textarea))
    observer.observe(shape)
    return () => observer.disconnect()
  }, [editing, label])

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
        placeholder={LABEL_PLACEHOLDER}
        aria-label="Node label"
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
      className={cn(
        "line-clamp-3 whitespace-pre-wrap wrap-break-word select-none",
        !label && "opacity-40",
      )}
    >
      {label || LABEL_PLACEHOLDER}
    </p>
  )
}
