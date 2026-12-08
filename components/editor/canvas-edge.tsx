"use client"

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react"

import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  useReactFlow,
  useStore,
  type EdgeProps,
  Position,
} from "@xyflow/react"
import { useTranslations } from "next-intl"

import { edgeMarkerUrl } from "@/components/editor/edge-markers"
import { useIsNewEdge } from "@/hooks/use-canvas-arrivals"
import { usePlayHighlight } from "@/hooks/use-play-mode"
import { useCanvasPreferences } from "@/hooks/use-canvas-preferences"
import { drawEdgeIn } from "@/lib/edge-draw-in"
import { edgeProtocolName } from "@/lib/edge-protocols"
import {
  edgeArrowheadsOf,
  edgeRoutingOf,
  edgeStrokeOf,
  isEdgeAnimated,
  MAX_ANIMATED_EDGE_COUNT,
  STROKE_DASHARRAY,
} from "@/lib/edge-style"
import { sketchEdgePath } from "@/lib/sketch-paths"
import { cn } from "@/lib/utils"
import type { CanvasEdge, CanvasNode, EdgeRouting } from "@/types/canvas"

/**
 * Edge stroke color: the theme's `--canvas-edge` token (`ui-context.md`),
 * thin, so edges stay secondary.
 */
export const EDGE_COLOR = "var(--canvas-edge)"

/** Visible stroke width; the hit area is wider but invisible. */
export const EDGE_STROKE_WIDTH = 1.5

// Invisible stroke around the path that takes hover and clicks, so thin
// edges are easy to hit without drawing them any thicker.
const EDGE_HIT_WIDTH = 24

/**
 * Radius of the grab area at each end of a connection (React Flow's
 * `reconnectRadius`, spec 39a). React Flow centers that area this far out
 * from the end, along the side it leaves; the visible handle sits at the same
 * spot.
 */
export const EDGE_END_HANDLE_RADIUS = 10

/** Visible end handle radius, in pixels. */
const END_HANDLE_DOT_RADIUS = 4

/** Where React Flow puts the grab area of an end leaving through `side`. */
function endHandleCenter(x: number, y: number, side: Position) {
  const shift = EDGE_END_HANDLE_RADIUS
  return {
    x: side === Position.Left ? x - shift : side === Position.Right ? x + shift : x,
    y: side === Position.Top ? y - shift : side === Position.Bottom ? y + shift : y,
  }
}

function selectReconnectable(state: { edgesReconnectable: boolean }): boolean {
  return state.edgesReconnectable
}

// `nodrag` / `nopan` / `nowheel` keep pointer and wheel input on the label
// from dragging nodes, panning or zooming the canvas; `nokey` keeps its keys
// from React Flow's own keyboard handling.
const LABEL_ANCHOR_CLASS =
  "nodrag nopan nowheel nokey pointer-events-auto absolute left-0 top-0"
const LABEL_TEXT_CLASS = "text-xs leading-5"

interface PathPoints {
  sourceX: number
  sourceY: number
  targetX: number
  targetY: number
  sourcePosition: Position
  targetPosition: Position
}

/**
 * The edge path and its midpoint for a routing: elbow = smooth-step, curved
 * = bezier, straight = a straight line (React Flow's path helpers). The label
 * always sits at the returned midpoint, whatever the routing.
 */
function edgePath(routing: EdgeRouting, points: PathPoints): [string, number, number] {
  if (routing === "curved") {
    const [path, x, y] = getBezierPath(points)
    return [path, x, y]
  }
  if (routing === "straight") {
    const [path, x, y] = getStraightPath(points)
    return [path, x, y]
  }
  const [path, x, y] = getSmoothStepPath({ ...points, borderRadius: 10 })
  return [path, x, y]
}

/** Above `MAX_ANIMATED_EDGE_COUNT` edges, flow animations pause. */
function selectTooManyToAnimate(state: { edges: unknown[] }): boolean {
  return state.edges.length > MAX_ANIMATED_EDGE_COUNT
}

/**
 * A canvas edge (specs 16 and 38): its path follows the edge's routing
 * (elbow, curved or straight), its stroke and arrowheads follow its flow
 * unless set (`lib/edge-style.ts`; heads are the shared markers of
 * `EdgeMarkerDefs`), and streams flow slowly (CSS `stroke-dashoffset`,
 * paused with reduced motion and above 150 edges). Dimmed at rest and
 * brightened while hovered or selected, with a wide invisible hit area. In
 * the Sketch style the line is drawn by rough.js (seeded by the edge ID,
 * memoized per path) over the same path, which still carries the heads and
 * the hit area. The label pill reads `protocol · action` (protocol in Geist
 * Mono) with the note as a small muted badge beside it. Double-click the edge
 * to edit the action in place; the label sits at the path midpoint, rendered
 * through `EdgeLabelRenderer`, and is saved with `updateEdgeData` (an edge
 * change that Liveblocks syncs).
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
  style,
  selected,
}: EdgeProps<CanvasEdge>) {
  const t = useTranslations("canvas.edge")
  const { updateEdgeData } = useReactFlow<CanvasNode, CanvasEdge>()
  // Play mode (spec 47): the travelled connection lit, the others dimmed.
  const play = usePlayHighlight()
  const playState = play ? (play.edgeId === id ? "current" : "dim") : undefined
  const [pathHovered, setPathHovered] = useState(false)
  const [labelHovered, setLabelHovered] = useState(false)
  const [editing, setEditing] = useState(false)
  // A connection that just appeared draws itself once (spec 43).
  const groupRef = useRef<SVGGElement>(null)
  const isNew = useIsNewEdge(id)
  const hasDrawnIn = useRef(false)
  useLayoutEffect(() => {
    if (!isNew || hasDrawnIn.current || !groupRef.current) return
    hasDrawnIn.current = true
    drawEdgeIn(groupRef.current)
  }, [isNew])

  const [path, labelX, labelY] = edgePath(edgeRoutingOf(data), {
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
  })
  const dasharray = STROKE_DASHARRAY[edgeStrokeOf(data)]
  const heads = edgeArrowheadsOf(data)
  const tooManyToAnimate = useStore(selectTooManyToAnimate)
  // End handles: on the selected connection, while ends can be dragged.
  const showEndHandles = useStore(selectReconnectable) && selected && !editing
  const endHandles = showEndHandles
    ? [
        endHandleCenter(sourceX, sourceY, sourcePosition),
        endHandleCenter(targetX, targetY, targetPosition),
      ]
    : []
  const flowClass = isEdgeAnimated(data) && !tooManyToAnimate ? "edge-flow" : undefined

  const { style: canvasStyle } = useCanvasPreferences()
  const isSketch = canvasStyle === "sketch"
  // Memoized per (edge, path) inside `sketchEdgePath`.
  const sketchPath = isSketch ? sketchEdgePath(id, path) : null

  const label = data?.label ?? ""
  const protocol = data?.protocol ? edgeProtocolName(data.protocol) : ""
  const note = data?.note ?? ""
  const pillText = [protocol, label].filter(Boolean).join(" · ")
  const active = selected || pathHovered || labelHovered || editing
  const showPill = editing || pillText !== "" || active

  function saveLabel(next: string) {
    setEditing(false)
    const trimmed = next.trim()
    if (trimmed !== label) updateEdgeData(id, { label: trimmed })
  }

  return (
    <>
      <g
        ref={groupRef}
        // `nopan` also keeps double-clicks on the edge from zooming the canvas.
        className="nopan cursor-pointer transition-opacity duration-150"
        data-play={playState}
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
          markerStart={edgeMarkerUrl(heads.start)}
          markerEnd={edgeMarkerUrl(heads.end)}
          interactionWidth={EDGE_HIT_WIDTH}
          className={sketchPath === null ? flowClass : undefined}
          style={{
            stroke: EDGE_COLOR,
            strokeWidth: EDGE_STROKE_WIDTH,
            strokeLinecap: "round",
            strokeLinejoin: "round",
            ...style,
            strokeDasharray: dasharray,
            // The sketched line below replaces the straight stroke; the
            // markers have their own color and stay.
            ...(sketchPath !== null && { stroke: "transparent" }),
          }}
        />
        {sketchPath !== null ? (
          <path
            d={sketchPath}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={cn("edge-line pointer-events-none", flowClass)}
            style={{
              stroke: EDGE_COLOR,
              strokeWidth: EDGE_STROKE_WIDTH,
              strokeDasharray: dasharray,
            }}
          />
        ) : null}
      </g>
      {endHandles.map((center, index) => (
        // Drawn only: React Flow's invisible grab area at the same spot takes
        // the drag (`.react-flow__edgeupdater`).
        <circle
          key={index}
          aria-hidden
          data-export-ignore
          cx={center.x}
          cy={center.y}
          r={END_HANDLE_DOT_RADIUS}
          className="pointer-events-none"
          style={{ fill: "var(--bg-base)", stroke: "var(--accent-primary)", strokeWidth: 1.5 }}
        />
      ))}
      <EdgeLabelRenderer>
        {showPill || note ? (
          <div
            className={LABEL_ANCHOR_CLASS}
            data-play={playState}
            style={labelTransform(labelX, labelY)}
            onMouseEnter={() => setLabelHovered(true)}
            onMouseLeave={() => setLabelHovered(false)}
          >
            {editing ? (
              <EdgeLabelInput initialValue={label} sketch={isSketch} onSave={saveLabel} />
            ) : showPill ? (
              // A button so keyboard users can reach it and open the editor
              // with Enter or Space; pointer users still double-click (a
              // single click does nothing, as before).
              <button
                type="button"
                tabIndex={play ? -1 : undefined}
                aria-label={pillText ? t("edit", { label: pillText }) : t("hint")}
                className={cn(
                  LABEL_TEXT_CLASS,
                  "block",
                  isSketch && "font-sketch text-sm",
                  "max-w-60 cursor-text truncate whitespace-pre rounded-full px-2 text-balance outline-none focus-visible:ring-1 focus-visible:ring-brand",
                  pillText
                    ? "border border-surface-border bg-surface text-copy-primary"
                    : "text-copy-faint",
                )}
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
                {protocol ? (
                  <span className="font-mono text-[11px]">{protocol}</span>
                ) : null}
                {protocol && label ? (
                  <span aria-hidden className="text-copy-muted">
                    {" · "}
                  </span>
                ) : null}
                {label || (protocol ? null : t("hint"))}
              </button>
            ) : null}
            {note ? (
              // Beside the pill, so the pill stays centered on the path; on
              // its own, centered there itself.
              <span
                className={cn(
                  "pointer-events-none block whitespace-pre rounded-full border border-surface-border bg-surface px-1.5 text-[10px] leading-4 text-copy-muted tabular",
                  isSketch && "font-sketch text-xs",
                  showPill && "absolute left-full top-1/2 ml-1 -translate-y-1/2",
                )}
              >
                {note}
              </span>
            ) : null}
          </div>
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
  /** Sketch style: the label uses the hand-drawn font. */
  sketch: boolean
  onSave: (value: string) => void
}

/**
 * The label editor: a pill-shaped input that grows with its text (an
 * invisible copy of the text in the same grid cell sets the width). Saves on
 * blur, Enter or Escape.
 */
function EdgeLabelInput({ initialValue, sketch, onSave }: EdgeLabelInputProps) {
  const t = useTranslations("canvas.edge")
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
        LABEL_TEXT_CLASS,
        sketch && "font-sketch text-sm",
        "grid rounded-full border border-brand bg-surface",
      )}
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      <span
        aria-hidden
        className="invisible col-start-1 row-start-1 min-w-12 whitespace-pre px-2"
      >
        {value || t("hint")}
      </span>
      <input
        ref={inputRef}
        value={value}
        size={1}
        aria-label={t("input")}
        placeholder={t("hint")}
        className="col-start-1 row-start-1 w-full min-w-0 bg-transparent px-2 text-copy-primary outline-none placeholder:text-copy-faint"
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={save}
      />
    </div>
  )
}
