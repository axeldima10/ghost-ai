"use client"

import { useEffect, useRef, useState, type KeyboardEvent } from "react"

import {
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  useReactFlow,
  type EdgeProps,
} from "@xyflow/react"

import { cn } from "@/lib/utils"
import type { CanvasEdge, CanvasNode } from "@/types/canvas"

/** Edge stroke color (`ui-context.md`); thin, so edges stay secondary. */
export const EDGE_COLOR = "#f8fafc"

/** Visible stroke width; the hit area is wider but invisible. */
export const EDGE_STROKE_WIDTH = 1.5

// Invisible stroke around the path that takes hover and clicks, so thin
// edges are easy to hit without drawing them any thicker.
const EDGE_HIT_WIDTH = 24

const LABEL_HINT = "Add label"

// `nodrag` / `nopan` / `nowheel` keep pointer and wheel input on the label
// from dragging nodes, panning or zooming the canvas; `nokey` keeps its keys
// from React Flow's own keyboard handling.
const LABEL_BASE_CLASS =
  "nodrag nopan nowheel nokey pointer-events-auto absolute left-0 top-0 text-xs leading-5"

/**
 * A canvas edge: right-angle (smooth-step) path with an arrow at the target,
 * dimmed at rest and brightened while hovered or selected, with a wide
 * invisible hit area. Double-click the edge to edit its label in place; the
 * label sits at the path midpoint from `getSmoothStepPath`, rendered through
 * `EdgeLabelRenderer`, and is saved with `updateEdgeData` (an edge change
 * that Liveblocks syncs).
 */
export function CanvasEdgeView({
  id,
  data,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markerEnd,
  style,
  selected,
}: EdgeProps<CanvasEdge>) {
  const { updateEdgeData } = useReactFlow<CanvasNode, CanvasEdge>()
  const [pathHovered, setPathHovered] = useState(false)
  const [labelHovered, setLabelHovered] = useState(false)
  const [editing, setEditing] = useState(false)

  const [path, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    borderRadius: 10,
  })

  const label = data?.label ?? ""
  const active = selected || pathHovered || labelHovered || editing

  function saveLabel(next: string) {
    setEditing(false)
    const trimmed = next.trim()
    if (trimmed !== label) updateEdgeData(id, { label: trimmed })
  }

  return (
    <>
      <g
        // `nopan` also keeps double-clicks on the edge from zooming the canvas.
        className="nopan cursor-pointer transition-opacity duration-150"
        style={{ opacity: active ? 1 : 0.55 }}
        onMouseEnter={() => setPathHovered(true)}
        onMouseLeave={() => setPathHovered(false)}
        onDoubleClick={(event) => {
          event.stopPropagation()
          setEditing(true)
        }}
      >
        <BaseEdge
          path={path}
          markerEnd={markerEnd}
          interactionWidth={EDGE_HIT_WIDTH}
          style={{
            stroke: EDGE_COLOR,
            strokeWidth: EDGE_STROKE_WIDTH,
            strokeLinecap: "round",
            strokeLinejoin: "round",
            ...style,
          }}
        />
      </g>
      <EdgeLabelRenderer>
        {editing ? (
          <EdgeLabelInput
            initialValue={label}
            x={labelX}
            y={labelY}
            onSave={saveLabel}
          />
        ) : label || active ? (
          // A button so keyboard users can reach it and open the editor with
          // Enter or Space; pointer users still double-click (a single click
          // does nothing, as before).
          <button
            type="button"
            aria-label={label ? `Edit edge label: ${label}` : "Add edge label"}
            className={cn(
              LABEL_BASE_CLASS,
              "max-w-60 cursor-text truncate whitespace-pre rounded-full px-2 outline-none focus-visible:ring-1 focus-visible:ring-brand",
              label
                ? "border border-surface-border bg-surface text-copy-primary"
                : "text-copy-faint",
            )}
            style={labelTransform(labelX, labelY)}
            onMouseEnter={() => setLabelHovered(true)}
            onMouseLeave={() => setLabelHovered(false)}
            onFocus={() => setLabelHovered(true)}
            onBlur={() => setLabelHovered(false)}
            onClick={(event) => {
              // `detail` is 0 for keyboard activation (Enter / Space).
              if (event.detail === 0) setEditing(true)
            }}
            onDoubleClick={(event) => {
              event.stopPropagation()
              setEditing(true)
            }}
          >
            {label || LABEL_HINT}
          </button>
        ) : null}
      </EdgeLabelRenderer>
    </>
  )
}

function labelTransform(x: number, y: number) {
  return { transform: `translate(-50%, -50%) translate(${x}px, ${y}px)` }
}

interface EdgeLabelInputProps {
  initialValue: string
  x: number
  y: number
  onSave: (value: string) => void
}

/**
 * The label editor: a pill-shaped input that grows with its text (an
 * invisible copy of the text in the same grid cell sets the width). Saves on
 * blur, Enter or Escape.
 */
function EdgeLabelInput({ initialValue, x, y, onSave }: EdgeLabelInputProps) {
  const [value, setValue] = useState(initialValue)
  const inputRef = useRef<HTMLInputElement>(null)
  const savedRef = useRef(false)

  useEffect(() => {
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [])

  function save() {
    if (savedRef.current) return
    savedRef.current = true
    onSave(value)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    event.stopPropagation()
    // Enter that confirms an IME composition must not save the label.
    if (event.key === "Enter" && event.nativeEvent.isComposing) return
    if (event.key === "Enter" || event.key === "Escape") {
      event.preventDefault()
      save()
    }
  }

  return (
    <div
      className={cn(
        LABEL_BASE_CLASS,
        "inline-grid rounded-full border border-brand bg-surface",
      )}
      style={labelTransform(x, y)}
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      <span
        aria-hidden
        className="invisible col-start-1 row-start-1 min-w-12 whitespace-pre px-2"
      >
        {value || LABEL_HINT}
      </span>
      <input
        ref={inputRef}
        value={value}
        size={1}
        aria-label="Edge label"
        placeholder={LABEL_HINT}
        className="col-start-1 row-start-1 w-full min-w-0 bg-transparent px-2 text-copy-primary outline-none placeholder:text-copy-faint"
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={save}
      />
    </div>
  )
}
