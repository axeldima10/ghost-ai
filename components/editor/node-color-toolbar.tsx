"use client"

import {
  useRef,
  type CSSProperties,
  type KeyboardEvent,
  type SyntheticEvent,
} from "react"

import { NodeToolbar, Position } from "@xyflow/react"

import { cn } from "@/lib/utils"
import { NODE_COLORS, type NodeColor } from "@/types/canvas"

export interface NodeColorToolbarProps {
  /** Show the toolbar (the node is selected and not being edited). */
  isVisible: boolean
  /** The node's current color (a `NODE_COLORS` fill). */
  value: string
  onChange: (color: NodeColor) => void
}

// Keep pointer and wheel events inside the toolbar, so pressing a swatch
// neither drags the node nor pans or zooms the canvas. The toolbar is a
// portal, so React events would otherwise bubble to the node's handlers.
function stop(event: SyntheticEvent) {
  event.stopPropagation()
}

/** Index offset per radio-group navigation key; Home/End handled apart. */
const STEP_KEYS: Record<string, number> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
}

/**
 * Floating toolbar above a selected node with one swatch per `NODE_COLORS`
 * pair. Each swatch shows the pair's fill with a dot of its text color;
 * the active one has a ring in its text color, and hovering glows in it.
 * Keyboard: a radio group with one tab stop (the checked swatch); arrow
 * keys, Home and End move focus and pick the color, wrapping around.
 */
export function NodeColorToolbar({
  isVisible,
  value,
  onChange,
}: NodeColorToolbarProps) {
  const swatchRefs = useRef<(HTMLButtonElement | null)[]>([])
  const checkedIndex = NODE_COLORS.findIndex((color) => color.fill === value)
  // With an unknown color, the first swatch takes the tab stop.
  const tabStopIndex = checkedIndex === -1 ? 0 : checkedIndex

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const count = NODE_COLORS.length
    let next: number
    if (event.key === "Home") next = 0
    else if (event.key === "End") next = count - 1
    else if (event.key in STEP_KEYS) {
      next = (tabStopIndex + STEP_KEYS[event.key] + count) % count
    } else return

    event.preventDefault()
    swatchRefs.current[next]?.focus()
    if (next !== checkedIndex) onChange(NODE_COLORS[next].fill)
  }

  return (
    <NodeToolbar
      isVisible={isVisible}
      position={Position.Top}
      offset={12}
      // `nokey`: React Flow ignores keys from here, so arrow keys on a
      // swatch do not move the node.
      className="nodrag nopan nowheel nokey"
      onPointerDown={stop}
      onMouseDown={stop}
      onClick={stop}
      onDoubleClick={stop}
      onWheel={stop}
    >
      <div
        role="radiogroup"
        aria-label="Node color"
        onKeyDown={handleKeyDown}
        className="flex items-center gap-1.5 rounded-full border border-surface-border bg-surface p-1.5 shadow-lg"
      >
        {NODE_COLORS.map((color, index) => {
          const active = index === checkedIndex
          return (
            <button
              key={color.name}
              ref={(element) => {
                swatchRefs.current[index] = element
              }}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={color.name}
              title={color.name}
              tabIndex={index === tabStopIndex ? 0 : -1}
              onClick={() => {
                if (!active) onChange(color.fill)
              }}
              style={
                {
                  "--swatch-fill": color.fill,
                  "--swatch-text": color.text,
                } as CSSProperties
              }
              className={cn(
                "flex size-6 cursor-pointer items-center justify-center rounded-full border bg-(--swatch-fill) transition-shadow outline-none",
                "hover:shadow-[0_0_0_1px_var(--swatch-text),0_0_6px_-1px_var(--swatch-text)]",
                "focus-visible:shadow-[0_0_0_1px_var(--swatch-text),0_0_6px_-1px_var(--swatch-text)]",
                active
                  ? "border-(--swatch-text) shadow-[0_0_0_2px_var(--color-surface),0_0_0_3.5px_var(--swatch-text)] hover:shadow-[0_0_0_2px_var(--color-surface),0_0_0_3.5px_var(--swatch-text),0_0_8px_0_var(--swatch-text)]"
                  : "border-surface-border-subtle",
              )}
            >
              <span
                aria-hidden
                className="size-2 rounded-full bg-(--swatch-text)"
              />
            </button>
          )
        })}
      </div>
    </NodeToolbar>
  )
}
