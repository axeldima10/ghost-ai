import type { CSSProperties, ReactNode } from "react"

import {
  SVG_SHAPE_DETAILS,
  SVG_SHAPE_PATHS,
} from "@/components/editor/node-shape"
import { isComponentNode, isNetworkZone, isNoteNode, isTextNode, isZoneNode } from "@/lib/canvas-nodes"
import { readHierarchy, sizeOf } from "@/lib/canvas-zones"
import { edgeArrowheadsOf, edgeStrokeOf } from "@/lib/edge-style"
import { nodeColorOf, nodePalette } from "@/lib/node-colors"
import { noteColors } from "@/lib/note-tones"
import { componentKindOf } from "@/lib/system-components"
import { cn } from "@/lib/utils"
import type { CanvasNode, CanvasSnapshot, ComponentNode, EdgeStroke } from "@/types/canvas"

/** Fixed preview viewport, in SVG units. */
const PREVIEW_WIDTH = 320
const PREVIEW_HEIGHT = 180
const PREVIEW_PADDING = 16

/** Whether a node is drawn as an icon tile (37a). */
function isShownAsIcon(node: CanvasNode): boolean {
  return isComponentNode(node) && node.data.display === "icon" && node.data.kind !== undefined
}

/** The preview's drawing area, in SVG units. */
export interface PreviewViewport {
  width: number
  height: number
  padding: number
}

const PREVIEW_VIEWPORT: PreviewViewport = {
  width: PREVIEW_WIDTH,
  height: PREVIEW_HEIGHT,
  padding: PREVIEW_PADDING,
}

/** Where things are drawn, in diagram units, for `renderOverlay`. */
export interface PreviewGeometry {
  /** Screen units per diagram unit: divide by it to get a constant size. */
  scale: number
  /** A node's drawn box (its tile when shown as an icon). */
  boxOf: (nodeId: string) => Box | undefined
  /** A connection's drawn line, from its source to its target. */
  lineOf: (edgeId: string) => { from: Point; to: Point } | null
}

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

/**
 * Absolute boxes of every node: a node inside a zone (spec 40) stores a
 * position relative to it.
 */
function boxesOf(diagram: CanvasSnapshot): Map<string, Box> {
  const { absolute } = readHierarchy(diagram.nodes)
  return new Map(
    diagram.nodes.map((node) => {
      const position = absolute.get(node.id) ?? node.position
      return [node.id, { x: position.x, y: position.y, ...sizeOf(node) }]
    }),
  )
}

export interface Point {
  x: number
  y: number
}

function centerOf(box: Box): Point {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

/** Length of an arrowhead, in screen pixels whatever the preview's scale. */
const PREVIEW_HEAD_SIZE = 5

/**
 * Where the line from the box's center toward `toward` leaves the box, so a
 * connection starts and ends at the outline (close enough for every shape at
 * preview size) and its arrowhead is not hidden under the node.
 */
function borderPoint(box: Box, toward: Point): Point {
  const center = centerOf(box)
  const dx = toward.x - center.x
  const dy = toward.y - center.y
  if (dx === 0 && dy === 0) return center
  const t = Math.min(
    dx === 0 ? Infinity : box.width / 2 / Math.abs(dx),
    dy === 0 ? Infinity : box.height / 2 / Math.abs(dy),
  )
  return { x: center.x + dx * t, y: center.y + dy * t }
}

/** A small triangle at `tip`, pointing away from `from`. */
function arrowHead(from: Point, tip: Point, size: number): string {
  const length = Math.hypot(tip.x - from.x, tip.y - from.y) || 1
  const ux = (tip.x - from.x) / length
  const uy = (tip.y - from.y) / length
  const baseX = tip.x - ux * size
  const baseY = tip.y - uy * size
  const half = size * 0.55
  return [
    `${tip.x},${tip.y}`,
    `${baseX - uy * half},${baseY + ux * half}`,
    `${baseX + uy * half},${baseY - ux * half}`,
  ].join(" ")
}

/** Bounding box of all nodes; a unit box when there are none. */
function boundsOf(boxes: Box[]): Box {
  if (boxes.length === 0) return { x: 0, y: 0, width: 1, height: 1 }
  const minX = Math.min(...boxes.map((b) => b.x))
  const minY = Math.min(...boxes.map((b) => b.y))
  const maxX = Math.max(...boxes.map((b) => b.x + b.width))
  const maxY = Math.max(...boxes.map((b) => b.y + b.height))
  return {
    x: minX,
    y: minY,
    width: Math.max(maxX - minX, 1),
    height: Math.max(maxY - minY, 1),
  }
}

/**
 * Preview dash patterns per stroke, in screen pixels (strokes do not scale
 * with the preview), so async and dotted connections read at card size.
 */
const PREVIEW_DASHES: Record<EdgeStroke, string | undefined> = {
  solid: undefined,
  dashed: "4 3",
  dotted: "1 2.5",
}

/** The `--step` of a scene part (spec 52b): when it plays, in steps. */
function stepStyle(step: number | undefined): CSSProperties | undefined {
  return step === undefined ? undefined : ({ "--step": step } as CSSProperties)
}

/** Side of the icon box `renderIcon` draws in. */
const PREVIEW_ICON_SIZE = 16

/** The tile of a component shown as an icon: a centered square. */
function tileOf(box: Box): Box {
  const side = Math.min(box.width, box.height) * 0.75
  const center = centerOf(box)
  return { x: center.x - side / 2, y: center.y - side / 2, width: side, height: side }
}

function PreviewNode({
  node,
  box,
  renderIcon,
}: {
  node: ComponentNode
  box: Box
  renderIcon?: (node: ComponentNode) => ReactNode
}) {
  const { x, y, width, height } = box
  const { shape, kind } = node.data
  // Palette colors are CSS variables: they go in `style`, which follows the
  // theme, not in presentation attributes.
  const palette = nodePalette(nodeColorOf(node.data.color))
  const common = {
    style: { fill: palette.fill, stroke: palette.stroke },
    strokeWidth: 1,
    vectorEffect: "non-scaling-stroke" as const,
    // Services run by someone else have a dashed outline, as on the canvas.
    strokeDasharray: kind && componentKindOf(kind).dashed ? PREVIEW_DASHES.dashed : undefined,
  }

  if (isShownAsIcon(node)) {
    const iconSide = width * 0.62
    const inset = (width - iconSide) / 2
    return (
      <>
        <rect x={x} y={y} width={width} height={height} rx={width * 0.2} {...common} />
        {renderIcon && (
          <g
            transform={`translate(${x + inset} ${y + inset}) scale(${iconSide / PREVIEW_ICON_SIZE})`}
          >
            {renderIcon(node)}
          </g>
        )}
      </>
    )
  }

  switch (shape) {
    case "rectangle":
      return <rect x={x} y={y} width={width} height={height} rx={12} {...common} />
    case "pill":
      return (
        <rect
          x={x}
          y={y}
          width={width}
          height={height}
          rx={Math.min(width, height) / 2}
          {...common}
        />
      )
    case "circle":
      return (
        <ellipse
          cx={x + width / 2}
          cy={y + height / 2}
          rx={width / 2}
          ry={height / 2}
          {...common}
        />
      )
    default: {
      // Diamond, hexagon, cylinder, queue: the node shape's own 100×100 outline,
      // stretched to the node's box.
      const path = SVG_SHAPE_PATHS[shape]
      const detail = SVG_SHAPE_DETAILS[shape]
      return (
        <svg
          x={x}
          y={y}
          width={width}
          height={height}
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          overflow="visible"
        >
          {path ? <path d={path} strokeLinejoin="round" {...common} /> : null}
          {detail ? (
            <path d={detail} {...common} style={{ ...common.style, fill: "none" }} />
          ) : null}
        </svg>
      )
    }
  }
}

/**
 * Where a diagram is drawn in a viewport: the drawn box of every node (its
 * tile when shown as an icon), in diagram units, and the scale and offset
 * that fit them in the viewport. Exported so a page can place HTML over the
 * picture (the home page's explanation card, spec 52a).
 */
export function previewLayout(diagram: CanvasSnapshot, viewport: PreviewViewport = PREVIEW_VIEWPORT) {
  const boxes = boxesOf(diagram)
  const bounds = boundsOf([...boxes.values()])
  // Components shown as icons are their tile: lines end at its border.
  for (const node of diagram.nodes) {
    const box = boxes.get(node.id)
    if (box && isShownAsIcon(node)) boxes.set(node.id, tileOf(box))
  }
  const scale = Math.min(
    (viewport.width - viewport.padding * 2) / bounds.width,
    (viewport.height - viewport.padding * 2) / bounds.height,
  )
  const offsetX = (viewport.width - bounds.width * scale) / 2 - bounds.x * scale
  const offsetY = (viewport.height - bounds.height * scale) / 2 - bounds.y * scale
  /** A box in viewport units. */
  const inViewport = (box: Box): Box => ({
    x: offsetX + box.x * scale,
    y: offsetY + box.y * scale,
    width: box.width * scale,
    height: box.height * scale,
  })
  return { boxes, scale, offsetX, offsetY, inViewport }
}

/**
 * A static picture of a diagram (a starter template or a saved canvas):
 * zones as faint rounded frames (dashed for network boundaries), components
 * drawn as their icon tile or their kind's shape and color (dashed outline for external
 * services), notes as small tone-colored cards, free text as a faint bar,
 * connections as straight lines between outlines with their flow's stroke
 * (dashed for async, dotted for replication) and arrowheads, scaled to fit a
 * fixed viewport. No React Flow instance involved.
 */
export function TemplatePreview({
  diagram,
  label,
  renderIcon,
  renderOverlay,
  viewport = PREVIEW_VIEWPORT,
  sceneStepOf,
  className,
}: {
  diagram: CanvasSnapshot
  /**
   * Draws a component's icon in a 16 × 16 SVG box. Left out where the icons
   * would only weigh (the home page): tiles then show their color alone.
   */
  renderIcon?: (node: ComponentNode) => ReactNode
  /** Extra drawing above the connections and under the nodes. */
  renderOverlay?: (geometry: PreviewGeometry) => ReactNode
  /** Another drawing area than the 16:9 card's (set the same ratio in `className`). */
  viewport?: PreviewViewport
  /** Accessible name of the picture; without one it is decorative. */
  label?: string
  /**
   * Makes the picture a scene that builds itself (spec 52b): the step at
   * which each node appears. Zones fade in first, a connection draws half a
   * step after its first end, its arrowheads half a step later. Played by a
   * `PlayOnView` around the picture.
   */
  sceneStepOf?: (nodeId: string) => number
  className?: string
}) {
  const { boxes, scale, offsetX, offsetY } = previewLayout(diagram, viewport)
  const boxOf = (id: string): Box => boxes.get(id) ?? { x: 0, y: 0, width: 0, height: 0 }
  const lineOf: PreviewGeometry["lineOf"] = (edgeId) => {
    const edge = diagram.edges.find(({ id }) => id === edgeId)
    const source = edge && boxes.get(edge.source)
    const target = edge && boxes.get(edge.target)
    if (!source || !target) return null
    return {
      from: borderPoint(source, centerOf(target)),
      to: borderPoint(target, centerOf(source)),
    }
  }

  return (
    <svg
      viewBox={`0 0 ${viewport.width} ${viewport.height}`}
      className={cn(
        "aspect-[16/9] w-full rounded-xl border border-surface-border bg-page",
        className,
      )}
      role={label ? "img" : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
    >
      <g transform={`translate(${offsetX} ${offsetY}) scale(${scale})`}>
        {diagram.nodes.filter(isZoneNode).map((zone) => {
          const { x, y, width, height } = boxOf(zone.id)
          const palette = nodePalette(nodeColorOf(zone.data.color))
          return (
            <rect
              key={zone.id}
              x={x}
              y={y}
              width={width}
              height={height}
              rx={16}
              strokeWidth={1}
              strokeDasharray={isNetworkZone(zone.data.zoneKind) ? "4 3" : undefined}
              vectorEffect="non-scaling-stroke"
              className={sceneStepOf ? "scene-fade" : undefined}
              style={{
                fill: `color-mix(in srgb, ${palette.stroke} 6%, transparent)`,
                stroke: palette.stroke,
                ...stepStyle(sceneStepOf && 0),
              }}
            />
          )
        })}
        {diagram.edges.map((edge) => {
          const line = lineOf(edge.id)
          if (!line) return null
          const { from, to } = line
          const heads = edgeArrowheadsOf(edge.data)
          const headSize = PREVIEW_HEAD_SIZE / scale
          const dashes = PREVIEW_DASHES[edgeStrokeOf(edge.data)]
          const step = sceneStepOf && Math.min(sceneStepOf(edge.source), sceneStepOf(edge.target)) + 0.5
          // A solid line draws itself; a dashed one would lose its dashes, so it fades.
          const lineScene = sceneStepOf && (dashes ? "scene-fade" : "scene-line")
          const headScene = sceneStepOf ? "scene-fade" : undefined
          const headStyle = stepStyle(step === undefined ? undefined : step + 0.5)
          return (
            <g key={edge.id}>
              <line
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                className={cn("stroke-copy-muted", lineScene)}
                style={stepStyle(step)}
                pathLength={lineScene === "scene-line" ? 1 : undefined}
                strokeWidth={1}
                strokeLinecap="round"
                strokeDasharray={dashes}
                vectorEffect="non-scaling-stroke"
              />
              {heads.end !== "none" && (
                <polygon
                  points={arrowHead(from, to, headSize)}
                  className={cn("fill-copy-muted", headScene)}
                  style={headStyle}
                />
              )}
              {heads.start !== "none" && (
                <polygon
                  points={arrowHead(to, from, headSize)}
                  className={cn("fill-copy-muted", headScene)}
                  style={headStyle}
                />
              )}
            </g>
          )
        })}
        {renderOverlay?.({ scale, boxOf: (id) => boxes.get(id), lineOf })}
        {diagram.nodes.map((node) => {
          const box = boxOf(node.id)
          if (isZoneNode(node)) return null
          if (sceneStepOf) {
            return (
              <g key={node.id} className="scene-node" style={stepStyle(sceneStepOf(node.id))}>
                {drawNode(node, box)}
              </g>
            )
          }
          return drawNode(node, box)
        })}
      </g>
    </svg>
  )

  /** A node other than a zone, as the preview draws it. */
  function drawNode(node: CanvasNode, box: Box) {
    if (isZoneNode(node)) return null
    if (isNoteNode(node)) {
      const colors = noteColors(node.data.tone)
      return (
        <rect
          key={node.id}
          {...box}
          rx={4}
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
          style={{ fill: colors.fill, stroke: colors.stroke }}
        />
      )
    }
    if (isTextNode(node)) {
      return (
        <rect
          key={node.id}
          x={box.x}
          y={box.y + box.height / 3}
          width={box.width * 0.8}
          height={box.height / 3}
          rx={4}
          className="fill-copy-faint"
        />
      )
    }
    return <PreviewNode key={node.id} node={node} box={box} renderIcon={renderIcon} />
  }
}
