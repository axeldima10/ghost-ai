"use client"

import { useEffect, useLayoutEffect, useRef, type KeyboardEvent } from "react"

import {
  NodeResizeControl,
  Position,
  ResizeControlVariant,
  useStore,
  type ReactFlowState,
} from "@xyflow/react"

import { cn } from "@/lib/utils"

const selectedNodeCount = (state: ReactFlowState) =>
  state.nodes.reduce((count, node) => count + (node.selected ? 1 : 0), 0)

/** Whether this node is the only selected one (its Enter key opens editing). */
export function useIsOnlySelection(selected: boolean): boolean {
  return useStore(selectedNodeCount) === 1 && selected
}

function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(target.tagName))
  )
}

/**
 * Enter starts editing while `active` (the node is the only selection and
 * not already being edited), like component labels.
 */
export function useEnterToEdit(active: boolean, startEditing: () => void) {
  const start = useRef(startEditing)
  useEffect(() => {
    start.current = startEditing
  })
  useEffect(() => {
    if (!active) return
    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key !== "Enter" || event.repeat) return
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (isTypingTarget(event.target)) return
      event.preventDefault()
      start.current()
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [active])
}

interface InlineTextAreaProps {
  value: string
  placeholder: string
  ariaLabel: string
  maxLength: number
  onChange: (value: string) => void
  onStopEditing: () => void
  className?: string
}

/**
 * The text field of a note or free text while it is edited: focused with
 * its text selected when it opens, as tall as its text (the node grows with
 * it), Escape or Ctrl/Cmd+Enter to finish (plain Enter is a new line).
 * `nodrag` / `nopan` / `nowheel` keep pointer and wheel input on the text.
 */
export function InlineTextArea({
  value,
  placeholder,
  ariaLabel,
  maxLength,
  onChange,
  onStopEditing,
  className,
}: InlineTextAreaProps) {
  const ref = useRef<HTMLTextAreaElement>(null)

  // A node just added stays hidden until React Flow has measured it, and a
  // hidden field cannot take the focus: try again for a few frames.
  useEffect(() => {
    let frame = 0
    let tries = 0
    const focus = () => {
      const textarea = ref.current
      if (!textarea) return
      textarea.focus()
      if (document.activeElement === textarea) textarea.select()
      else if (++tries < 10) frame = requestAnimationFrame(focus)
    }
    focus()
    return () => cancelAnimationFrame(frame)
  }, [])

  // Fit the height to the text on every change, remote edits included.
  useLayoutEffect(() => {
    const textarea = ref.current
    if (!textarea) return
    textarea.style.height = "0px"
    textarea.style.height = `${textarea.scrollHeight}px`
  }, [value])

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key === "Escape" ||
      (event.key === "Enter" && (event.metaKey || event.ctrlKey))
    ) {
      event.preventDefault()
      event.stopPropagation()
      onStopEditing()
    }
  }

  return (
    <textarea
      ref={ref}
      value={value}
      placeholder={placeholder}
      aria-label={ariaLabel}
      maxLength={maxLength}
      rows={1}
      spellCheck={false}
      onChange={(event) => onChange(event.target.value)}
      onBlur={onStopEditing}
      onKeyDown={handleKeyDown}
      className={cn(
        "nodrag nopan nowheel block w-full resize-none overflow-hidden bg-transparent p-0 wrap-break-word outline-none [scrollbar-width:none] placeholder:text-current placeholder:opacity-40",
        className,
      )}
    />
  )
}

// Invisible 10px-wide lines on the left and right sides: notes and free
// text are resized in width only, their height follows the text.
const WIDTH_LINE_CLASS =
  "border-transparent! [&.left]:w-2.5! [&.right]:w-2.5! after:absolute after:-inset-1 after:content-['']"

/** Left and right resize lines that change only the width (min `minWidth`). */
export function WidthResizeControls({ minWidth }: { minWidth: number }) {
  return (
    <>
      {[Position.Left, Position.Right].map((position) => (
        <NodeResizeControl
          key={position}
          position={position}
          variant={ResizeControlVariant.Line}
          resizeDirection="horizontal"
          minWidth={minWidth}
          className={WIDTH_LINE_CLASS}
        />
      ))}
    </>
  )
}

/** The 1.5px accent selection outline, 4px out, shared with components. */
export function SelectionOutline({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      data-export-ignore
      className={cn(
        "pointer-events-none absolute -inset-1 rounded-[3px] border-[1.5px] border-brand",
        className,
      )}
    />
  )
}
