"use client"

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react"

import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  useReactFlow,
  useStore,
  useStoreApi,
  ViewportPortal,
  type EdgeProps,
  Position,
} from "@xyflow/react"
import { GripVertical } from "lucide-react"
import { useTranslations } from "next-intl"

import { useEdgeLabelPlacement } from "@/components/editor/edge-label-placement"
import { geometryEdgeOf, geometryNodesOf, useEdgeGeometry } from "@/components/editor/use-edge-geometry"
import { edgeMarkerUrl } from "@/components/editor/edge-markers"
import { useIsNewEdge } from "@/hooks/use-canvas-arrivals"
import { usePlayHighlight, type PlayHighlight } from "@/hooks/use-play-mode"
import { useCanvasPreferences } from "@/hooks/use-canvas-preferences"
import { fontClassOf } from "@/lib/canvas-fonts"
import { drawEdgeIn } from "@/lib/edge-draw-in"
import {
  anchorAt,
  bendThrough,
  layoutEdges,
  labelPositionAt,
  labelPositionPoint,
  pointAlong,
  type BendHandle,
  type EdgeGeometry,
  type GeometryNode,
  type Point,
} from "@/lib/edge-geometry"
import { EDGE_LABEL_MAX_WIDTH } from "@/lib/edge-label-layout"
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
import type {
  CanvasEdge,
  CanvasEdgeData,
  CanvasNode,
  EdgeBend,
  EdgeLabelPosition,
  EdgeRouting,
} from "@/types/canvas"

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
 * Radius of React Flow's own end grab areas (`reconnectRadius`). They are
 * hidden since spec 50 (`app/globals.css`): ends are dragged with the
 * handles drawn here, which sit on the real ends.
 */
export const EDGE_END_HANDLE_RADIUS = 10

/** Visible end handle radius, and the radius that takes the drag, in pixels. */
const END_HANDLE_DOT_RADIUS = 4
const END_HANDLE_HIT_RADIUS = 9
/** Above every node, even a selected one inside zones. */
const HANDLE_LAYER = 5000

/** A pointer must move this far (pixels) before a label drag starts. */
const DRAG_THRESHOLD = 3
/** A placed label farther than this from its line gets a leader line. */
const LEADER_MIN_OFFSET = 12

/** `data` without one optional field. */
function without<K extends keyof CanvasEdgeData>(data: CanvasEdgeData, key: K): CanvasEdgeData {
  const next = { ...data }
  delete next[key]
  return next
}

/** What an end drag shows while the pointer moves. */
interface EndDrag {
  end: "source" | "target"
  point: Point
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
 * = bezier, straight = a straight line (React Flow's path helpers). The
 * midpoint is where the label sits until the label layout places it.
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

/** How a connection looks during play: hidden, lit in the accent, just appeared, or shown. */
function edgePlayState(play: PlayHighlight, id: string): string {
  if (!play.shown.has(id)) return "hidden"
  if (play.current.has(id)) return "current"
  return play.fresh.has(id) ? "fresh" : "shown"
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
 * Mono), cut at `EDGE_LABEL_MAX_WIDTH` (280 px) with the full text on hover, and the note sits under
 * it. Where the label goes is decided by the label layout (spec 38a,
 * `edge-label-placement.tsx`): on a horizontal stretch, beside a vertical
 * one, or around the path, away from components and other labels. The note
 * shows when the label sits on or beside its line, or while the connection
 * is hovered or selected. Double-click the edge to edit the action in place
 * (the label stays where it was); it is rendered through
 * `EdgeLabelRenderer` and saved with `updateEdgeData` (an edge change that
 * Liveblocks syncs).
 */
export function CanvasEdgeView({
  id,
  source,
  target,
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
  const reactFlow = useReactFlow<CanvasNode, CanvasEdge>()
  const { updateEdgeData, screenToFlowPosition } = reactFlow
  const storeApi = useStoreApi()
  // Play mode (specs 47 and 47a): only connections reached so far show;
  // the travelled one (or the lesson step's route) is lit in the accent.
  const play = usePlayHighlight()
  const playState = play ? edgePlayState(play, id) : undefined
  const isFresh = play?.fresh.has(id) ?? false
  const replay = play?.replay ?? 0
  const [pathHovered, setPathHovered] = useState(false)
  const [labelHovered, setLabelHovered] = useState(false)
  const [editing, setEditing] = useState(false)
  // Drags in progress (spec 50): an end, the path's bend, the label.
  const [endDrag, setEndDrag] = useState<EndDrag | null>(null)
  const [bendPreview, setBendPreview] = useState<EdgeGeometry | null>(null)
  const [labelDrag, setLabelDrag] = useState<EdgeLabelPosition | null>(null)
  // A connection that just appeared draws itself once (spec 43).
  const groupRef = useRef<SVGGElement>(null)
  const isNew = useIsNewEdge(id)
  const hasDrawnIn = useRef(false)
  useLayoutEffect(() => {
    if (!isNew || hasDrawnIn.current || !groupRef.current) return
    hasDrawnIn.current = true
    drawEdgeIn(groupRef.current)
  }, [isNew])
  // A connection that appears during play draws itself (again on replay).
  useLayoutEffect(() => {
    if (isFresh && groupRef.current) drawEdgeIn(groupRef.current)
  }, [isFresh, replay])

  // The path comes from the canvas-wide layout (spec 50); React Flow's own
  // handle positions are only a fallback until both nodes are measured.
  const geometry = useEdgeGeometry(id)
  const drawn = bendPreview ?? geometry
  const [fallbackPath, fallbackX, fallbackY] = edgePath(edgeRoutingOf(data), {
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
  })
  const path = drawn?.path ?? fallbackPath
  const points: Point[] = drawn?.points ?? [
    { x: sourceX, y: sourceY },
    { x: targetX, y: targetY },
  ]
  const labelX = drawn?.mid.x ?? fallbackX
  const labelY = drawn?.mid.y ?? fallbackY
  const dasharray = STROKE_DASHARRAY[edgeStrokeOf(data)]
  const heads = edgeArrowheadsOf(data)
  const tooManyToAnimate = useStore(selectTooManyToAnimate)
  // Handles: on the selected connection, while it can be edited.
  const canEdit = useStore(selectReconnectable) && !play
  const showHandles = canEdit && selected && !editing && drawn !== undefined
  const flowClass = isEdgeAnimated(data) && !tooManyToAnimate ? "edge-flow" : undefined

  const { style: canvasStyle } = useCanvasPreferences()
  const isSketch = canvasStyle === "sketch"
  const labelFont = fontClassOf(data?.font, canvasStyle)
  // Memoized per (edge, path) inside `sketchEdgePath`.
  const sketchPath = isSketch ? sketchEdgePath(id, path) : null

  const label = data?.label ?? ""
  const protocol = data?.protocol ? edgeProtocolName(data.protocol) : ""
  const note = data?.note ?? ""
  const pillText = [protocol, label].filter(Boolean).join(" · ")
  const active = selected || pathHovered || labelHovered || editing
  const showPill = editing || pillText !== "" || active
  const showsLabel = showPill || note !== ""
  // Only labels with text are placed; the hint of an empty connection shows
  // at the midpoint, so hovering one never moves the others.
  const placed = pillText !== "" || note !== ""

  // A label the user placed (spec 50), or the one being dragged.
  const labelPosition = labelDrag ?? data?.labelPosition
  const fixedCenter = placed && labelPosition && drawn ? labelPositionPoint(points, labelPosition) : undefined
  const leaderFrom =
    fixedCenter && labelPosition && Math.hypot(labelPosition.offset.x, labelPosition.offset.y) > LEADER_MIN_OFFSET
      ? pointAlong(points, labelPosition.at)
      : undefined

  // The label's measured size, for the layout (offset sizes ignore the zoom).
  const anchorRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0, pillHeight: 0 })
  useLayoutEffect(() => {
    const anchor = anchorRef.current
    if (!showsLabel || !anchor) return
    const measure = () => {
      // The pill (or the editor, or a lone note) comes first.
      const first = anchor.querySelector("[data-label-pill]") ?? anchor.firstElementChild
      const next = {
        width: anchor.offsetWidth,
        height: anchor.offsetHeight,
        pillHeight: first instanceof HTMLElement ? first.offsetHeight : anchor.offsetHeight,
      }
      setSize((current) =>
        current.width === next.width && current.height === next.height && current.pillHeight === next.pillHeight
          ? current
          : next,
      )
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(anchor)
    return () => observer.disconnect()
  }, [showsLabel, editing])
  // While the label is edited, the layout keeps it where it was.
  const placement = useEdgeLabelPlacement(
    id,
    editing
      ? null
      : {
          path,
          width: placed ? size.width : 0,
          height: placed ? size.height : 0,
          pillHeight: placed ? size.pillHeight : 0,
          selected: selected ?? false,
          ...(fixedCenter && { fixed: fixedCenter }),
        },
  )
  // Outside the layout (null), the label stays at the midpoint.
  const shown = fixedCenter ? { ...fixedCenter, place: 1 as const, crowded: false } : placed && placement ? placement : undefined
  // The note crowds the canvas when its label had to move off its line.
  const noteVisible = active || (shown !== undefined && shown.place !== 3 && !shown.crowded)

  function saveLabel(next: string) {
    setEditing(false)
    const trimmed = next.trim()
    if (trimmed !== label) updateEdgeData(id, { label: trimmed })
  }

  /** The edge's data as stored now (never a stale render's). */
  function currentData(): CanvasEdgeData {
    return reactFlow.getEdge(id)?.data ?? { label: "" }
  }

  function flowPoint(event: { clientX: number; clientY: number }): Point {
    return screenToFlowPosition({ x: event.clientX, y: event.clientY })
  }

  // --- Ends (spec 50): drop on an outline to fix the end there, in a
  // node's middle to make it automatic, on another node to move it there.
  function startEndDrag(event: ReactPointerEvent, end: EndDrag["end"]) {
    trackPointer(
      event,
      (move) => setEndDrag({ end, point: flowPoint(move) }),
      (up, cancelled) => {
        setEndDrag(null)
        if (cancelled) return
        const point = flowPoint(up)
        const hit = nodeAtPoint(geometryNodesOf(storeApi.getState().nodeLookup), point)
        const edge = reactFlow.getEdge(id)
        if (!hit || !edge) return
        const other = end === "source" ? edge.target : edge.source
        if (hit.id === other) return
        const anchor = anchorAt(hit.attach ?? hit.box, point, up.altKey)
        const key = end === "source" ? "sourceAnchor" : "targetAnchor"
        const data = edge.data ?? { label: "" }
        const nextData = anchor ? { ...data, [key]: anchor } : without(data, key)
        reactFlow.updateEdge(
          id,
          end === "source"
            ? { source: hit.id, sourceHandle: null, data: nextData }
            : { target: hit.id, targetHandle: null, data: nextData },
        )
      },
    )
  }

  // --- The path's bend (spec 50): the inner segment (or the curve) follows
  // the pointer; the whole canvas is laid out again so the preview matches.
  function startBendDrag(event: ReactPointerEvent, handle: BendHandle) {
    if (!drawn) return
    const ends = { source: drawn.source, target: drawn.target }
    const nodes = geometryNodesOf(storeApi.getState().nodeLookup)
    const edges = (storeApi.getState().edges as CanvasEdge[]).map(geometryEdgeOf)
    let bend: EdgeBend | null = null
    trackPointer(
      event,
      (move) => {
        bend = bendThrough(handle.axis, ends.source, ends.target, flowPoint(move))
        const shaped = edges.map((edge) => (edge.id === id ? { ...edge, bend: bend! } : edge))
        setBendPreview(layoutEdges(nodes, shaped).get(id) ?? null)
      },
      (_up, cancelled) => {
        setBendPreview(null)
        if (cancelled || !bend) return
        updateEdgeData(id, { ...currentData(), bend }, { replace: true })
      },
    )
  }

  function resetBend() {
    const data = currentData()
    if (data.bend) updateEdgeData(id, without(data, "bend"), { replace: true })
  }

  // --- The label (spec 50): drag it onto its line (it snaps and slides) or
  // anywhere off it; a double-click on its grip puts it back to automatic.
  function startLabelDrag(event: ReactPointerEvent) {
    if (event.button !== 0 || !canEdit) return
    const start = { x: event.clientX, y: event.clientY }
    let moved = false
    let position: EdgeLabelPosition | null = null
    trackPointer(
      event,
      (move) => {
        if (!moved && Math.hypot(move.clientX - start.x, move.clientY - start.y) < DRAG_THRESHOLD) return
        moved = true
        position = labelPositionAt(points, flowPoint(move))
        setLabelDrag(position)
      },
      (_up, cancelled) => {
        setLabelDrag(null)
        if (cancelled || !moved || !position) return
        updateEdgeData(id, { ...currentData(), labelPosition: position }, { replace: true })
      },
      false,
    )
  }

  function resetLabelPosition() {
    const data = currentData()
    if (data.labelPosition) updateEdgeData(id, without(data, "labelPosition"), { replace: true })
  }

  /** Arrow keys on the grip move the label: 1 px, 10 px with Shift. */
  function handleGripKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const step = event.shiftKey ? 10 : 1
    const delta =
      event.key === "ArrowLeft" ? { x: -step, y: 0 }
      : event.key === "ArrowRight" ? { x: step, y: 0 }
      : event.key === "ArrowUp" ? { x: 0, y: -step }
      : event.key === "ArrowDown" ? { x: 0, y: step }
      : null
    if (!delta) return
    event.preventDefault()
    event.stopPropagation()
    const from = data?.labelPosition ?? (shown ? labelPositionAt(points, shown) : null)
    if (!from) return
    updateEdgeData(
      id,
      {
        ...currentData(),
        labelPosition: { at: from.at, offset: { x: from.offset.x + delta.x, y: from.offset.y + delta.y } },
      },
      { replace: true },
    )
  }

  const endHandles = showHandles && drawn ? ([["source", drawn.source], ["target", drawn.target]] as const) : []
  const dragFrom = endDrag && drawn ? (endDrag.end === "source" ? drawn.target : drawn.source) : null

  return (
    <>
      <g
        ref={groupRef}
        // `nopan` also keeps double-clicks on the edge from zooming the canvas.
        className="nopan cursor-pointer transition-opacity duration-150"
        data-play={playState}
        data-source={source}
        data-target={target}
        style={{ opacity: endDrag ? 0.25 : active ? 1 : 0.55 }}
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
      {leaderFrom && fixedCenter ? (
        // A label placed off its line points back at it.
        <line
          aria-hidden
          x1={leaderFrom.x}
          y1={leaderFrom.y}
          x2={fixedCenter.x}
          y2={fixedCenter.y}
          className="pointer-events-none"
          data-label-leader={id}
          style={{ stroke: EDGE_COLOR, strokeWidth: 1, strokeDasharray: "2 3", opacity: active ? 0.9 : 0.5 }}
        />
      ) : null}
      {dragFrom && endDrag ? (
        <line
          aria-hidden
          data-export-ignore
          x1={dragFrom.x}
          y1={dragFrom.y}
          x2={endDrag.point.x}
          y2={endDrag.point.y}
          className="pointer-events-none"
          style={{ stroke: "var(--accent-primary)", strokeWidth: 1.5, strokeDasharray: "4 4" }}
        />
      ) : null}
      {showHandles && drawn ? (
        // Above the nodes: a node's own connection handles sit where the
        // ends do, and would otherwise take the press.
        <ViewportPortal>
          {drawn.bendHandle ? (
            <BendHandleView
              handle={drawn.bendHandle}
              label={t("bendHandle")}
              onPointerDown={(event) => startBendDrag(event, drawn.bendHandle!)}
              onDoubleClick={resetBend}
            />
          ) : null}
          {endHandles.map(([end, point]) => (
            <div
              key={end}
              data-export-ignore
              data-edge-end={end}
              className="nodrag nopan absolute top-0 left-0 flex cursor-move items-center justify-center rounded-full"
              style={{
                width: END_HANDLE_HIT_RADIUS * 2,
                height: END_HANDLE_HIT_RADIUS * 2,
                transform: `translate(${point.x - END_HANDLE_HIT_RADIUS}px, ${point.y - END_HANDLE_HIT_RADIUS}px)`,
                pointerEvents: "auto",
                zIndex: HANDLE_LAYER,
              }}
              onPointerDown={(event) => startEndDrag(event, end)}
            >
              <span
                aria-hidden
                className="block rounded-full"
                style={{
                  width: END_HANDLE_DOT_RADIUS * 2,
                  height: END_HANDLE_DOT_RADIUS * 2,
                  background: "var(--bg-base)",
                  border: "1.5px solid var(--accent-primary)",
                  ...(endDrag?.end === end && {
                    transform: `translate(${endDrag.point.x - point.x}px, ${endDrag.point.y - point.y}px)`,
                  }),
                }}
              />
            </div>
          ))}
        </ViewportPortal>
      ) : null}
      <EdgeLabelRenderer>
        {showsLabel ? (
          <div
            ref={anchorRef}
            className={cn(LABEL_ANCHOR_CLASS, "flex flex-col items-center gap-0.5", labelDrag && "cursor-grabbing")}
            data-play={playState}
            data-edge-label={id}
            data-label-place={shown?.place}
            data-label-fixed={fixedCenter ? "" : undefined}
            style={{
              ...labelTransform(shown?.x ?? labelX, shown?.y ?? labelY, size.pillHeight),
              // Hidden until placed, so it never flashes at the midpoint.
              ...(placed && placement === undefined && !fixedCenter && { visibility: "hidden" as const }),
            }}
            onMouseEnter={() => setLabelHovered(true)}
            onMouseLeave={() => setLabelHovered(false)}
          >
            {editing ? (
              <EdgeLabelInput initialValue={label} fontClass={labelFont} sketch={isSketch} onSave={saveLabel} />
            ) : showPill ? (
              <div data-label-pill className="relative flex items-center">
                {showHandles && pillText ? (
                  // The grip: drag to move the label, arrow keys to nudge it,
                  // double-click to put it back where the layout wants it.
                  <button
                    type="button"
                    aria-label={t("moveLabel")}
                    title={t("moveLabelHint")}
                    className="absolute top-1/2 right-full mr-0.5 flex size-4 -translate-y-1/2 cursor-grab items-center justify-center rounded-sm text-copy-muted outline-none hover:text-copy-primary focus-visible:ring-1 focus-visible:ring-brand"
                    onPointerDown={startLabelDrag}
                    onDoubleClick={(event) => {
                      event.stopPropagation()
                      resetLabelPosition()
                    }}
                    onKeyDown={handleGripKeyDown}
                  >
                    <GripVertical aria-hidden className="size-3" />
                  </button>
                ) : null}
                {/* A button so keyboard users can reach it and open the editor
                    with Enter or Space; pointer users double-click, or drag it. */}
                <button
                  type="button"
                  tabIndex={play ? -1 : undefined}
                  title={pillText || undefined}
                  aria-label={pillText ? t("edit", { label: pillText }) : t("hint")}
                  className={cn(
                    LABEL_TEXT_CLASS,
                    "block",
                    labelFont,
                    isSketch && !data?.font && "text-sm",
                    "truncate whitespace-pre rounded-full px-2 outline-none focus-visible:ring-1 focus-visible:ring-brand",
                    canEdit && pillText ? "cursor-grab" : "cursor-text",
                    pillText
                      ? "border border-surface-border bg-surface text-copy-primary"
                      : "text-copy-faint",
                  )}
                  style={{ maxWidth: EDGE_LABEL_MAX_WIDTH }}
                  onFocus={() => setLabelHovered(true)}
                  onBlur={() => setLabelHovered(false)}
                  onPointerDown={pillText ? startLabelDrag : undefined}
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
                    <span className={cn(data?.font ? undefined : "font-mono", "text-[11px]")}>{protocol}</span>
                  ) : null}
                  {protocol && label ? (
                    <span aria-hidden className="text-copy-muted">
                      {" · "}
                    </span>
                  ) : null}
                  {label || (protocol ? null : t("hint"))}
                </button>
              </div>
            ) : null}
            {note ? (
              // Under the pill; hidden (its room kept) when the label had to
              // move off its line, until the connection is hovered or selected.
              <span
                className={cn(
                  "pointer-events-none block truncate whitespace-pre rounded-full border border-surface-border bg-surface px-1.5 text-[10px] leading-4 text-copy-muted tabular",
                  labelFont,
                  isSketch && !data?.font && "text-xs",
                  showPill && !noteVisible && "invisible",
                )}
                style={{ maxWidth: EDGE_LABEL_MAX_WIDTH }}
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

/** The handle that shapes a path: a small pill across its inner segment. */
function BendHandleView({
  handle,
  label,
  onPointerDown,
  onDoubleClick,
}: {
  handle: BendHandle
  label: string
  onPointerDown: (event: ReactPointerEvent) => void
  onDoubleClick: () => void
}) {
  // Long across the segment it moves: a vertical segment moves sideways.
  const [width, height] = handle.axis === "x" ? [6, 14] : handle.axis === "y" ? [14, 6] : [9, 9]
  const cursor = handle.axis === "x" ? "ew-resize" : handle.axis === "y" ? "ns-resize" : "move"
  return (
    <div
      data-export-ignore
      role="img"
      aria-label={label}
      data-bend-handle={handle.axis}
      className="nodrag nopan absolute top-0 left-0 rounded-[3px]"
      style={{
        width,
        height,
        transform: `translate(${handle.x - width / 2}px, ${handle.y - height / 2}px)`,
        background: "var(--bg-base)",
        border: "1.5px solid var(--accent-primary)",
        cursor,
        pointerEvents: "auto",
        zIndex: HANDLE_LAYER,
      }}
      onPointerDown={onPointerDown}
      onDoubleClick={(event) => {
        event.stopPropagation()
        onDoubleClick()
      }}
    />
  )
}

/** The node under a dropped end: the smallest one whose outline is within 12 px. */
function nodeAtPoint(nodes: readonly GeometryNode[], point: Point): GeometryNode | null {
  const margin = 12
  const hits = nodes.filter((node) => {
    if (!node.obstacle) return false
    const box = node.attach ?? node.box
    return (
      point.x >= box.x - margin &&
      point.x <= box.x + box.width + margin &&
      point.y >= box.y - margin &&
      point.y <= box.y + box.height + margin
    )
  })
  hits.sort((a, b) => a.box.width * a.box.height - b.box.width * b.box.height)
  return hits[0] ?? null
}

/**
 * Follows the pointer from a press until it is released (or cancelled),
 * on the window, so the drag goes on outside the handle.
 */
function trackPointer(
  event: ReactPointerEvent,
  onMove: (event: PointerEvent) => void,
  onUp: (event: PointerEvent, cancelled: boolean) => void,
  preventDefault = true,
) {
  if (event.button !== 0) return
  event.stopPropagation()
  if (preventDefault) event.preventDefault()
  const move = (next: PointerEvent) => onMove(next)
  const up = (next: PointerEvent) => {
    window.removeEventListener("pointermove", move)
    window.removeEventListener("pointerup", up)
    window.removeEventListener("pointercancel", up)
    onUp(next, next.type === "pointercancel")
  }
  window.addEventListener("pointermove", move)
  window.addEventListener("pointerup", up)
  window.addEventListener("pointercancel", up)
}

/** Centers the label's pill (its top `pillHeight` pixels) on the point. */
function labelTransform(x: number, y: number, pillHeight: number) {
  return { transform: `translate(${x}px, ${y - pillHeight / 2}px) translate(-50%, 0)` }
}

interface EdgeLabelInputProps {
  initialValue: string
  /** The label font class (spec 50). */
  fontClass: string
  /** Sketch style: the label uses the hand-drawn font. */
  sketch: boolean
  onSave: (value: string) => void
}

/**
 * The label editor: a pill-shaped input that grows with its text (an
 * invisible copy of the text in the same grid cell sets the width). Saves on
 * blur, Enter or Escape.
 */
function EdgeLabelInput({ initialValue, fontClass, sketch, onSave }: EdgeLabelInputProps) {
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
        fontClass,
        sketch && "text-sm",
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
