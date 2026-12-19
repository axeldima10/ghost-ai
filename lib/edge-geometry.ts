import { getBezierPath, Position } from "@xyflow/react"

import type {
  EdgeAnchor,
  EdgeBend,
  EdgeLabelPosition,
  EdgeRouting,
  EdgeSide,
  NodeShape,
} from "@/types/canvas"
import { EDGE_SIDES } from "@/types/canvas"

/**
 * Where connections meet nodes and how they run (spec 50). Pure: the canvas,
 * the checks and the AI share it, and every client computes the same result
 * from the same diagram, so nothing here is stored.
 *
 * 1. Ends: a fixed end (an anchor, or a legacy handle = the middle of that
 *    side) sits where it says; an automatic end faces the other node, and
 *    automatic ends sharing a side spread along it.
 * 2. Every end is projected onto the node's real outline (ellipse, diamond,
 *    hexagon, pill), with a small gap before an arrowhead.
 * 3. Elbow paths pick, among a few orthogonal routes, the one that goes
 *    through no other node and crosses the fewest lines; a bend set by the
 *    user forces its inner segment. Inner segments of different paths that
 *    run in the same corridor are then pushed apart.
 */

export interface Point {
  x: number
  y: number
}

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

/** The outline a connection end is projected onto. */
export type Outline = "rect" | "ellipse" | "diamond" | "hexagon" | "pill"

export interface GeometryNode {
  id: string
  /** The node's box, in absolute canvas coordinates. */
  box: Box
  /** The box ends attach to: the icon tile in the icon display, else `box`. */
  attach?: Box
  outline: Outline
  /** Zones are not obstacles: paths cross them freely. */
  obstacle: boolean
  /** A zone's title: paths go around it, like around components. */
  title?: Box
}

export interface GeometryEdge {
  id: string
  source: string
  target: string
  sourceHandle?: string | null
  targetHandle?: string | null
  sourceAnchor?: EdgeAnchor
  targetAnchor?: EdgeAnchor
  routing: EdgeRouting
  bend?: EdgeBend
  /** An arrowhead at this end: the line stops `END_GAP` short of the outline. */
  headAtSource: boolean
  headAtTarget: boolean
}

export interface EdgeEnd extends Point {
  side: EdgeSide
  at: number
  /** Set by the user (anchor or legacy handle), not chosen automatically. */
  fixed: boolean
}

/** The handle that shapes a path: where it is drawn and what it moves. */
export interface BendHandle extends Point {
  axis: "x" | "y" | "xy"
}

export interface EdgeGeometry {
  source: EdgeEnd
  target: EdgeEnd
  /** The path as a polyline (curves sampled). */
  points: Point[]
  /** SVG path data, corners rounded. */
  path: string
  /** Halfway along the path. */
  mid: Point
  /** The handle to shape the path; none on a straight line. */
  bendHandle: BendHandle | null
}

/** Space between an arrowhead's tip and the outline (Excalidraw's binding gap). */
export const END_GAP = 4
/** How far an elbow path leaves its node before its first turn. */
const STUB = 20
/** Automatic ends sharing a side spread between these fractions of it. */
const SPREAD_FROM = 0.2
const SPREAD_TO = 0.8
/** Corner radius of elbow paths. */
const CORNER_RADIUS = 10
/** Paths keep this far from other nodes. */
const CLEARANCE = 16
/** How many lines around obstacles an elbow route tries on each axis. */
const AROUND_CANDIDATES = 12
/** Two parallel inner segments closer than this share a corridor... */
const CORRIDOR = 10
/** ...when they overlap by more than this... */
const CORRIDOR_OVERLAP = 16
/** ...and are then pushed this far apart. */
const CORRIDOR_SPREAD = 12
/** Anchor positions snapped to, and how close the pointer must be. */
export const ANCHOR_SNAPS = [0.25, 0.5, 0.75] as const
export const ANCHOR_SNAP_DISTANCE = 6
/** A drop this deep inside a node (fraction of each half-size) makes the end automatic. */
const CENTER_FRACTION = 0.4

const HORIZONTAL_SIDES: readonly EdgeSide[] = ["left", "right"]

export function isEdgeSide(value: unknown): value is EdgeSide {
  return EDGE_SIDES.some((side) => side === value)
}

/** The outline of a node shape. */
export function outlineOf(shape: NodeShape | undefined): Outline {
  switch (shape) {
    case "circle":
      return "ellipse"
    case "diamond":
      return "diamond"
    case "hexagon":
      return "hexagon"
    case "pill":
      return "pill"
    default:
      return "rect"
  }
}

function centerOf(box: Box): Point {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

function normalOf(side: EdgeSide): Point {
  if (side === "top") return { x: 0, y: -1 }
  if (side === "bottom") return { x: 0, y: 1 }
  if (side === "left") return { x: -1, y: 0 }
  return { x: 1, y: 0 }
}

function positionOf(side: EdgeSide): Position {
  if (side === "top") return Position.Top
  if (side === "bottom") return Position.Bottom
  if (side === "left") return Position.Left
  return Position.Right
}

/** The sides of two boxes that face each other: `[from, to]`. */
export function facingSidesOf(from: Box, to: Box): [EdgeSide, EdgeSide] {
  const a = centerOf(from)
  const b = centerOf(to)
  const dx = b.x - a.x
  const dy = b.y - a.y
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? ["right", "left"] : ["left", "right"]
  return dy >= 0 ? ["bottom", "top"] : ["top", "bottom"]
}

/**
 * How deep the outline sits inside its box at a point of a side, as a
 * distance from that side: 0 for a rectangle, more where an ellipse or a
 * diamond curves away. `along` is the position along the side, 0 to 1.
 */
function outlineInset(outline: Outline, box: Box, side: EdgeSide, along: number): number {
  const horizontal = HORIZONTAL_SIDES.includes(side)
  // Half-size across the side (depth) and along it.
  const depth = horizontal ? box.width / 2 : box.height / 2
  const half = horizontal ? box.height / 2 : box.width / 2
  const u = Math.min(1, Math.abs(along * 2 - 1)) // 0 at the middle, 1 at a corner
  switch (outline) {
    case "ellipse":
      return depth * (1 - Math.sqrt(Math.max(0, 1 - u * u)))
    case "diamond":
      return depth * u
    case "hexagon":
      // Flat top and bottom between 25% and 75%; pointed left and right.
      if (horizontal) return box.width * 0.25 * u
      return u <= 0.5 ? 0 : depth * ((u - 0.5) / 0.5)
    case "pill": {
      // Round ends of radius h / 2 on the short sides of a wide pill.
      const radius = Math.min(box.width, box.height) / 2
      if (box.width >= box.height) {
        if (horizontal) {
          const offset = u * half
          return radius - Math.sqrt(Math.max(0, radius * radius - offset * offset))
        }
        const fromEnd = (1 - u) * half // distance from the box's short side
        if (fromEnd >= radius) return 0
        const dx = radius - fromEnd
        return radius - Math.sqrt(Math.max(0, radius * radius - dx * dx))
      }
      return outlineInset("rect", box, side, along)
    }
    default:
      return 0
  }
}

/** The point of a node's outline at `side`, `at` along it. */
export function outlinePoint(outline: Outline, box: Box, side: EdgeSide, at: number): Point {
  const inset = outlineInset(outline, box, side, at)
  switch (side) {
    case "top":
      return { x: box.x + box.width * at, y: box.y + inset }
    case "bottom":
      return { x: box.x + box.width * at, y: box.y + box.height - inset }
    case "left":
      return { x: box.x + inset, y: box.y + box.height * at }
    default:
      return { x: box.x + box.width - inset, y: box.y + box.height * at }
  }
}

/**
 * The anchor for a point dropped on or near a node: the nearest side and the
 * position along it, snapped to 25 / 50 / 75% within `ANCHOR_SNAP_DISTANCE`
 * pixels unless `free`. Null in the node's middle: the end becomes automatic.
 */
export function anchorAt(box: Box, point: Point, free = false): EdgeAnchor | null {
  const center = centerOf(box)
  const dx = point.x - center.x
  const dy = point.y - center.y
  if (Math.abs(dx) <= (box.width / 2) * CENTER_FRACTION && Math.abs(dy) <= (box.height / 2) * CENTER_FRACTION) {
    return null
  }
  const distances: [EdgeSide, number][] = [
    ["top", Math.abs(point.y - box.y)],
    ["bottom", Math.abs(point.y - (box.y + box.height))],
    ["left", Math.abs(point.x - box.x)],
    ["right", Math.abs(point.x - (box.x + box.width))],
  ]
  const [side] = distances.reduce((best, next) => (next[1] < best[1] ? next : best))
  const length = HORIZONTAL_SIDES.includes(side) ? box.height : box.width
  const raw = HORIZONTAL_SIDES.includes(side) ? (point.y - box.y) / box.height : (point.x - box.x) / box.width
  let at = Math.min(1, Math.max(0, raw))
  if (!free) {
    for (const snap of ANCHOR_SNAPS) {
      if (Math.abs(at - snap) * length <= ANCHOR_SNAP_DISTANCE) at = snap
    }
  }
  return { side, at: Math.round(at * 1000) / 1000 }
}

/** How close to a node's border a drop must be to fix the end there. */
export const OUTLINE_BAND = 12

/**
 * The anchor for a connection dropped on a node (spec 50): fixed where it
 * landed when within `OUTLINE_BAND` of the border, else none (automatic).
 */
export function dropAnchor(box: Box, point: Point, free = false): EdgeAnchor | null {
  const inside =
    point.x >= box.x - OUTLINE_BAND &&
    point.x <= box.x + box.width + OUTLINE_BAND &&
    point.y >= box.y - OUTLINE_BAND &&
    point.y <= box.y + box.height + OUTLINE_BAND
  if (!inside) return null
  const toBorder = Math.min(
    Math.abs(point.x - box.x),
    Math.abs(point.x - (box.x + box.width)),
    Math.abs(point.y - box.y),
    Math.abs(point.y - (box.y + box.height)),
  )
  return toBorder <= OUTLINE_BAND ? anchorAt(box, point, free) : null
}

interface EndSpec {
  node: GeometryNode
  side: EdgeSide
  at: number
  fixed: boolean
  head: boolean
}

function fixedEnd(anchor: EdgeAnchor | undefined, handle: string | null | undefined): { side: EdgeSide; at: number } | null {
  if (anchor) return anchor
  if (isEdgeSide(handle)) return { side: handle, at: 0.5 }
  return null
}

/**
 * Both ends of every edge: fixed ones as stored, automatic ones facing the
 * other node and spread along shared sides (ordered by where their other end
 * is, so lines don't cross at the node).
 */
function resolveEnds(nodes: Map<string, GeometryNode>, edges: readonly GeometryEdge[]) {
  const ends = new Map<string, [EndSpec, EndSpec]>()
  const shared = new Map<string, { edge: string; index: 0 | 1; key: number }[]>()
  for (const edge of edges) {
    const source = nodes.get(edge.source)
    const target = nodes.get(edge.target)
    if (!source || !target) continue
    const sourceBox = source.attach ?? source.box
    const targetBox = target.attach ?? target.box
    const [autoFrom, autoTo] = facingSidesOf(sourceBox, targetBox)
    const from = fixedEnd(edge.sourceAnchor, edge.sourceHandle)
    const to = fixedEnd(edge.targetAnchor, edge.targetHandle)
    const pair: [EndSpec, EndSpec] = [
      { node: source, side: from?.side ?? autoFrom, at: from?.at ?? 0.5, fixed: from !== null, head: edge.headAtSource },
      { node: target, side: to?.side ?? autoTo, at: to?.at ?? 0.5, fixed: to !== null, head: edge.headAtTarget },
    ]
    ends.set(edge.id, pair)
    pair.forEach((end, index) => {
      if (end.fixed) return
      const other = centerOf(pair[1 - index].node.attach ?? pair[1 - index].node.box)
      const key = HORIZONTAL_SIDES.includes(end.side) ? other.y : other.x
      const group = `${end.node.id}:${end.side}`
      const list = shared.get(group) ?? []
      list.push({ edge: edge.id, index: index as 0 | 1, key })
      shared.set(group, list)
    })
  }
  for (const list of shared.values()) {
    if (list.length < 2) continue
    list.sort((a, b) => a.key - b.key || (a.edge < b.edge ? -1 : 1))
    list.forEach((item, order) => {
      const end = ends.get(item.edge)![item.index]
      end.at = SPREAD_FROM + ((SPREAD_TO - SPREAD_FROM) * order) / (list.length - 1)
    })
  }
  straightenEnds(ends, shared)
  return ends
}

/** How far apart two facing ends can be and still be lined up. */
const STRAIGHTEN_DISTANCE = 40
/** The closest two ends on one side can get once lined up. */
const STRAIGHTEN_SPACING = 16

const OPPOSITE: Record<EdgeSide, EdgeSide> = { top: "bottom", bottom: "top", left: "right", right: "left" }

/** Where an end sits across its side, in flow coordinates. */
function crossOf(end: EndSpec): number {
  const box = end.node.attach ?? end.node.box
  return HORIZONTAL_SIDES.includes(end.side) ? box.y + end.at * box.height : box.x + end.at * box.width
}

/**
 * Lines up the two ends of a line that face each other but miss by a few
 * pixels, so it runs straight instead of taking a tiny step: one automatic end
 * slides to the other's height, if it stays on its side (10–90%) and clear of
 * its neighbours. The end with fewer neighbours moves first.
 */
function straightenEnds(
  ends: Map<string, [EndSpec, EndSpec]>,
  shared: Map<string, { edge: string; index: 0 | 1; key: number }[]>,
) {
  const groupOf = (end: EndSpec) => shared.get(`${end.node.id}:${end.side}`) ?? []
  for (const [id, pair] of ends) {
    const [a, b] = pair
    if (OPPOSITE[a.side] !== b.side || a.node === b.node) continue
    const gap = crossOf(b) - crossOf(a)
    if (gap === 0 || Math.abs(gap) >= STRAIGHTEN_DISTANCE) continue
    const movers = ([[a, b], [b, a]] as const)
      .filter(([end]) => !end.fixed)
      .sort(([x], [y]) => groupOf(x).length - groupOf(y).length)
    for (const [end, other] of movers) {
      const box = end.node.attach ?? end.node.box
      const length = HORIZONTAL_SIDES.includes(end.side) ? box.height : box.width
      const at = end.at + (crossOf(other) - crossOf(end)) / length
      if (at < 0.1 || at > 0.9) continue
      const neighbours = groupOf(end).filter((item) => item.edge !== id)
      const clear = neighbours.every((item) => {
        const near = ends.get(item.edge)![item.index]
        return Math.abs(near.at - at) * length >= STRAIGHTEN_SPACING && Math.sign(near.at - at) === Math.sign(near.at - end.at)
      })
      if (!clear) continue
      end.at = Math.round(at * 1000) / 1000
      break
    }
  }
}

/** How far an end stays from the bottom of an icon's label box. */
const LABEL_BOTTOM_INSET = 4

function placeEnd(spec: EndSpec): EdgeEnd {
  const attach = spec.node.attach
  // The name sits under an icon's tile: a line at the bottom starts below
  // the name instead of crossing it.
  const box =
    attach && spec.side === "bottom"
      ? { ...attach, height: spec.node.box.height - LABEL_BOTTOM_INSET }
      : (attach ?? spec.node.box)
  const point = outlinePoint(spec.node.outline, box, spec.side, spec.at)
  const normal = normalOf(spec.side)
  const gap = spec.head ? END_GAP : 0
  return {
    x: point.x + normal.x * gap,
    y: point.y + normal.y * gap,
    side: spec.side,
    at: spec.at,
    fixed: spec.fixed,
  }
}

// ---------------------------------------------------------------------------
// Polylines

function samePoint(a: Point, b: Point): boolean {
  return Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01
}

/** Drops repeated points and the middle of straight runs. */
export function simplify(points: readonly Point[]): Point[] {
  const out: Point[] = []
  for (const point of points) {
    if (out.length > 0 && samePoint(out[out.length - 1], point)) continue
    if (out.length >= 2) {
      const a = out[out.length - 2]
      const b = out[out.length - 1]
      const collinear =
        (Math.abs(a.x - b.x) < 0.01 && Math.abs(b.x - point.x) < 0.01) ||
        (Math.abs(a.y - b.y) < 0.01 && Math.abs(b.y - point.y) < 0.01)
      if (collinear) {
        // Keep a turn back (a spike) as is; merge only a straight run.
        const forward = (b.x - a.x) * (point.x - b.x) + (b.y - a.y) * (point.y - b.y) >= 0
        if (forward) {
          out[out.length - 1] = point
          continue
        }
      }
    }
    out.push({ ...point })
  }
  return out
}

function polylineLength(points: readonly Point[]): number {
  let total = 0
  for (let index = 1; index < points.length; index += 1) {
    total += Math.hypot(points[index].x - points[index - 1].x, points[index].y - points[index - 1].y)
  }
  return total
}

/** The point `at` (0 to 1) of the way along a polyline, by length. */
export function pointAlong(points: readonly Point[], at: number): Point {
  if (points.length === 0) return { x: 0, y: 0 }
  const target = polylineLength(points) * Math.min(1, Math.max(0, at))
  let walked = 0
  for (let index = 1; index < points.length; index += 1) {
    const a = points[index - 1]
    const b = points[index]
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    if (walked + length >= target && length > 0) {
      const t = (target - walked) / length
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
    }
    walked += length
  }
  return { ...points[points.length - 1] }
}

/** The polyline point nearest `point`: how far along (0 to 1), where, and how far away. */
export function nearestAlong(points: readonly Point[], point: Point): { at: number; point: Point; distance: number } {
  const total = polylineLength(points)
  let best = { at: 0, point: { ...(points[0] ?? point) }, distance: Infinity }
  let walked = 0
  for (let index = 1; index < points.length; index += 1) {
    const a = points[index - 1]
    const b = points[index]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const length2 = dx * dx + dy * dy
    const t = length2 === 0 ? 0 : Math.min(1, Math.max(0, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length2))
    const near = { x: a.x + dx * t, y: a.y + dy * t }
    const distance = Math.hypot(point.x - near.x, point.y - near.y)
    if (distance < best.distance) {
      best = { at: total === 0 ? 0 : (walked + Math.sqrt(length2) * t) / total, point: near, distance }
    }
    walked += Math.sqrt(length2)
  }
  return best
}

/** Rounded-corner SVG path through an orthogonal polyline. */
function roundedPath(points: readonly Point[], radius = CORNER_RADIUS): string {
  if (points.length === 0) return ""
  const fmt = (value: number) => Math.round(value * 100) / 100
  let d = `M${fmt(points[0].x)} ${fmt(points[0].y)}`
  for (let index = 1; index < points.length - 1; index += 1) {
    const prev = points[index - 1]
    const corner = points[index]
    const next = points[index + 1]
    const inLength = Math.hypot(corner.x - prev.x, corner.y - prev.y)
    const outLength = Math.hypot(next.x - corner.x, next.y - corner.y)
    const r = Math.min(radius, inLength / 2, outLength / 2)
    if (r <= 0.5) {
      d += ` L${fmt(corner.x)} ${fmt(corner.y)}`
      continue
    }
    const start = {
      x: corner.x - ((corner.x - prev.x) / inLength) * r,
      y: corner.y - ((corner.y - prev.y) / inLength) * r,
    }
    const end = {
      x: corner.x + ((next.x - corner.x) / outLength) * r,
      y: corner.y + ((next.y - corner.y) / outLength) * r,
    }
    d += ` L${fmt(start.x)} ${fmt(start.y)} Q${fmt(corner.x)} ${fmt(corner.y)} ${fmt(end.x)} ${fmt(end.y)}`
  }
  const last = points[points.length - 1]
  d += ` L${fmt(last.x)} ${fmt(last.y)}`
  return d
}

// ---------------------------------------------------------------------------
// Elbow routing

function segmentHitsBox(a: Point, b: Point, box: Box): boolean {
  const minX = Math.min(a.x, b.x)
  const maxX = Math.max(a.x, b.x)
  const minY = Math.min(a.y, b.y)
  const maxY = Math.max(a.y, b.y)
  return maxX > box.x && minX < box.x + box.width && maxY > box.y && minY < box.y + box.height
}

function inflate(box: Box, by: number): Box {
  return { x: box.x - by, y: box.y - by, width: box.width + by * 2, height: box.height + by * 2 }
}

function shrink(box: Box, by: number): Box {
  return inflate(box, -by)
}

/** A routed line and its bounds, to skip it quickly when far away. */
interface RoutedLine {
  points: Point[]
  bounds: Box
}

interface RouteContext {
  obstacles: { id: string; box: Box }[]
  sourceId: string
  targetId: string
  sourceBox: Box
  targetBox: Box
  routed: RoutedLine[]
}

function boundsOfPoints(points: readonly Point[]): Box {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const point of points) {
    if (point.x < minX) minX = point.x
    if (point.y < minY) minY = point.y
    if (point.x > maxX) maxX = point.x
    if (point.y > maxY) maxY = point.y
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
}

function boxesTouch(a: Box, b: Box): boolean {
  return a.x <= b.x + b.width && b.x <= a.x + a.width && a.y <= b.y + b.height && b.y <= a.y + a.height
}

/**
 * The vertical and horizontal runs of routed lines, as flat numbers
 * (x, y1, y2 and y, x1, x2), to count crossings without allocating.
 * Diagonal runs (curves, straight lines) don't count.
 */
interface CrossingIndex {
  vertical: number[]
  horizontal: number[]
}

function crossingIndexOf(lines: readonly RoutedLine[]): CrossingIndex {
  const vertical: number[] = []
  const horizontal: number[] = []
  for (const { points } of lines) {
    for (let k = 1; k < points.length; k += 1) {
      const p = points[k - 1]
      const q = points[k]
      if (Math.abs(p.x - q.x) < 0.01) vertical.push(p.x, Math.min(p.y, q.y), Math.max(p.y, q.y))
      else if (Math.abs(p.y - q.y) < 0.01) horizontal.push(p.y, Math.min(p.x, q.x), Math.max(p.x, q.x))
    }
  }
  return { vertical, horizontal }
}

/** How many routed runs the segment a–b crosses (touching ends don't count). */
function crossingsOf(a: Point, b: Point, index: CrossingIndex): number {
  let count = 0
  if (Math.abs(a.x - b.x) < 0.01) {
    const x = a.x
    const low = Math.min(a.y, b.y) + 0.5
    const high = Math.max(a.y, b.y) - 0.5
    const runs = index.horizontal
    for (let k = 0; k < runs.length; k += 3) {
      const y = runs[k]
      if (y > low && y < high && x > runs[k + 1] + 0.5 && x < runs[k + 2] - 0.5) count += 1
    }
  } else if (Math.abs(a.y - b.y) < 0.01) {
    const y = a.y
    const low = Math.min(a.x, b.x) + 0.5
    const high = Math.max(a.x, b.x) - 0.5
    const runs = index.vertical
    for (let k = 0; k < runs.length; k += 3) {
      const x = runs[k]
      if (x > low && x < high && y > runs[k + 1] + 0.5 && y < runs[k + 2] - 0.5) count += 1
    }
  }
  return count
}

/**
 * What a candidate route costs: hits, reversals, crossings, turns, then
 * length. Stops early (returns Infinity) once it can't beat `limit`.
 * `obstacles` are already inflated and exclude the route's own nodes.
 */
function routeCost(
  points: readonly Point[],
  obstacles: readonly Box[],
  crossings: CrossingIndex,
  context: RouteContext,
  limit: number,
): number {
  let cost = polylineLength(points)
  const last = points.length - 1
  for (let index = 2; index <= last; index += 1) {
    const p = points[index - 2]
    const a = points[index - 1]
    const b = points[index]
    const dot = (a.x - p.x) * (b.x - a.x) + (a.y - p.y) * (b.y - a.y)
    cost += dot < -0.01 ? 400 : 15
  }
  if (cost >= limit) return Infinity
  const ownSource = shrink(context.sourceBox, 1)
  const ownTarget = shrink(context.targetBox, 1)
  for (let index = 1; index <= last; index += 1) {
    const a = points[index - 1]
    const b = points[index]
    for (const box of obstacles) if (segmentHitsBox(a, b, box)) cost += 1000
    // A path must not run back through its own nodes (stubs excepted).
    if (index > 1 && segmentHitsBox(a, b, ownSource)) cost += 1000
    if (index < last && segmentHitsBox(a, b, ownTarget)) cost += 1000
    if (cost >= limit) return Infinity
  }
  for (let index = 1; index <= last; index += 1) {
    cost += crossingsOf(points[index - 1], points[index], crossings) * 30
    if (cost >= limit) return Infinity
  }
  return cost
}

/**
 * An elbow path from `source` to `target`: out of each node by `STUB`, then
 * the cheapest route with one vertical (`x`) or horizontal (`y`) inner
 * segment. A bend forces that segment's place.
 */
function elbowRoute(source: EdgeEnd, target: EdgeEnd, bend: EdgeBend | undefined, context: RouteContext): Point[] {
  const sn = normalOf(source.side)
  const tn = normalOf(target.side)
  const a = { x: source.x + sn.x * STUB, y: source.y + sn.y * STUB }
  const b = { x: target.x + tn.x * STUB, y: target.y + tn.y * STUB }
  const mid = { x: (source.x + target.x) / 2, y: (source.y + target.y) / 2 }
  const verticalAt = (x: number) => simplify([source, a, { x, y: a.y }, { x, y: b.y }, b, target])
  const horizontalAt = (y: number) => simplify([source, a, { x: a.x, y }, { x: b.x, y }, b, target])
  if (bend?.axis === "x") return verticalAt(mid.x + bend.value)
  if (bend?.axis === "y") return horizontalAt(mid.y + bend.value)

  const span: Box = {
    x: Math.min(a.x, b.x) - 200,
    y: Math.min(a.y, b.y) - 200,
    width: Math.abs(a.x - b.x) + 400,
    height: Math.abs(a.y - b.y) + 400,
  }
  const others = context.obstacles.filter(
    (obstacle) => obstacle.id !== context.sourceId && obstacle.id !== context.targetId,
  )
  const near = others.filter((obstacle) => boxesTouch(span, obstacle.box))
  const midX = (a.x + b.x) / 2
  const midY = (a.y + b.y) / 2
  const xs = new Set([midX, a.x, b.x])
  const ys = new Set([midY, a.y, b.y])
  const aroundX: number[] = []
  const aroundY: number[] = []
  for (const { box } of near) {
    aroundX.push(box.x - CLEARANCE, box.x + box.width + CLEARANCE)
    aroundY.push(box.y - CLEARANCE, box.y + box.height + CLEARANCE)
  }
  // The lines nearest the middle: farther ones are longer, so they only win
  // when everything nearer hits something, and checking them all is slow.
  aroundX.sort((p, q) => Math.abs(p - midX) - Math.abs(q - midX) || p - q)
  aroundY.sort((p, q) => Math.abs(p - midY) - Math.abs(q - midY) || p - q)
  for (const x of aroundX.slice(0, AROUND_CANDIDATES)) xs.add(x)
  for (const y of aroundY.slice(0, AROUND_CANDIDATES)) ys.add(y)
  // Only what a candidate can reach is checked: every route stays within
  // the ends and the candidate lines.
  const reach = boundsOfPoints([
    source,
    target,
    ...[...xs].map((x) => ({ x, y: a.y })),
    ...[...ys].map((y) => ({ x: a.x, y })),
  ])
  const obstacles = others
    .map((obstacle) => inflate(obstacle.box, CLEARANCE / 2))
    .filter((box) => boxesTouch(reach, box))
  const crossings = crossingIndexOf(context.routed.filter((line) => boxesTouch(reach, line.bounds)))

  // The default (no obstacle): the inner segment halfway, across the way out.
  const prefersVertical = HORIZONTAL_SIDES.includes(source.side)
  let best: Point[] = prefersVertical ? verticalAt((a.x + b.x) / 2) : horizontalAt((a.y + b.y) / 2)
  let bestCost = routeCost(best, obstacles, crossings, context, Infinity) - 1
  const consider = (route: Point[]) => {
    const cost = routeCost(route, obstacles, crossings, context, bestCost)
    if (cost < bestCost) {
      best = route
      bestCost = cost
    }
  }
  for (const x of xs) consider(verticalAt(x))
  for (const y of ys) consider(horizontalAt(y))
  return best
}

/** Indexes of a polyline's inner segments: not touching either end. */
function innerSegments(points: readonly Point[]): number[] {
  const out: number[] = []
  for (let index = 2; index < points.length - 1; index += 1) out.push(index)
  return out
}

/**
 * Pushes apart inner segments of different paths that run in the same
 * corridor: parallel, closer than `CORRIDOR`, overlapping by more than
 * `CORRIDOR_OVERLAP`. User-shaped paths keep their bend.
 */
function spreadCorridors(routes: { id: string; points: Point[]; locked: boolean }[]) {
  type Segment = { route: (typeof routes)[number]; index: number; vertical: boolean }
  const segments: Segment[] = []
  for (const route of routes) {
    if (route.locked) continue
    for (const index of innerSegments(route.points)) {
      const a = route.points[index - 1]
      const b = route.points[index]
      const vertical = Math.abs(a.x - b.x) < 0.01
      const horizontal = Math.abs(a.y - b.y) < 0.01
      if (vertical === horizontal) continue
      segments.push({ route, index, vertical })
    }
  }
  const coordinate = (s: Segment) => (s.vertical ? s.route.points[s.index].x : s.route.points[s.index].y)
  const range = (s: Segment): [number, number] => {
    const a = s.route.points[s.index - 1]
    const b = s.route.points[s.index]
    return s.vertical ? [Math.min(a.y, b.y), Math.max(a.y, b.y)] : [Math.min(a.x, b.x), Math.max(a.x, b.x)]
  }
  const move = (s: Segment, value: number) => {
    const a = s.route.points[s.index - 1]
    const b = s.route.points[s.index]
    if (s.vertical) {
      a.x = value
      b.x = value
    } else {
      a.y = value
      b.y = value
    }
  }
  for (let i = 0; i < segments.length; i += 1) {
    for (let j = i + 1; j < segments.length; j += 1) {
      const one = segments[i]
      const two = segments[j]
      if (one.route === two.route || one.vertical !== two.vertical) continue
      const gap = Math.abs(coordinate(one) - coordinate(two))
      if (gap >= CORRIDOR) continue
      const [a1, a2] = range(one)
      const [b1, b2] = range(two)
      if (Math.min(a2, b2) - Math.max(a1, b1) <= CORRIDOR_OVERLAP) continue
      const middle = (coordinate(one) + coordinate(two)) / 2
      const [low, high] = coordinate(one) <= coordinate(two) ? [one, two] : [two, one]
      move(low, middle - CORRIDOR_SPREAD / 2)
      move(high, middle + CORRIDOR_SPREAD / 2)
    }
  }
}

// ---------------------------------------------------------------------------
// Curves and straight lines

function sampleQuadratic(from: Point, control: Point, to: Point, steps = 16): Point[] {
  const out: Point[] = []
  for (let step = 0; step <= steps; step += 1) {
    const t = step / steps
    const a = (1 - t) ** 2
    const b = 2 * (1 - t) * t
    const c = t * t
    out.push({ x: a * from.x + b * control.x + c * to.x, y: a * from.y + b * control.y + c * to.y })
  }
  return out
}

function sampleCubicPath(path: string): Point[] {
  const numbers = path.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/g)?.map(Number) ?? []
  if (numbers.length < 8) return []
  const [x0, y0, x1, y1, x2, y2, x3, y3] = numbers
  const out: Point[] = []
  for (let step = 0; step <= 16; step += 1) {
    const t = step / 16
    const a = (1 - t) ** 3
    const b = 3 * (1 - t) ** 2 * t
    const c = 3 * (1 - t) * t * t
    const d = t ** 3
    out.push({ x: a * x0 + b * x1 + c * x2 + d * x3, y: a * y0 + b * y1 + c * y2 + d * y3 })
  }
  return out
}

function curvedGeometry(source: EdgeEnd, target: EdgeEnd, bend: EdgeBend | undefined) {
  const mid = { x: (source.x + target.x) / 2, y: (source.y + target.y) / 2 }
  if (bend?.axis === "xy") {
    const through = { x: mid.x + bend.x, y: mid.y + bend.y }
    const control = { x: 2 * through.x - mid.x, y: 2 * through.y - mid.y }
    const fmt = (value: number) => Math.round(value * 100) / 100
    return {
      path: `M${fmt(source.x)} ${fmt(source.y)} Q${fmt(control.x)} ${fmt(control.y)} ${fmt(target.x)} ${fmt(target.y)}`,
      points: sampleQuadratic(source, control, target),
      handle: through,
    }
  }
  const [path] = getBezierPath({
    sourceX: source.x,
    sourceY: source.y,
    targetX: target.x,
    targetY: target.y,
    sourcePosition: positionOf(source.side),
    targetPosition: positionOf(target.side),
  })
  const points = sampleCubicPath(path)
  return { path, points, handle: pointAlong(points, 0.5) }
}

// ---------------------------------------------------------------------------

/**
 * The geometry of every edge whose two nodes exist, in a stable order (by
 * edge ID), so all clients route the same way.
 */
export function layoutEdges(
  nodes: readonly GeometryNode[],
  edges: readonly GeometryEdge[],
): Map<string, EdgeGeometry> {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const ordered = [...edges].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const ends = resolveEnds(byId, ordered)
  const obstacles = nodes.flatMap((node) => [
    // The whole box: a line must not cross the name under an icon either.
    ...(node.obstacle ? [{ id: node.id, box: node.box }] : []),
    ...(node.title ? [{ id: node.id, box: node.title }] : []),
  ])
  const routed: RoutedLine[] = []
  const elbows: { id: string; points: Point[]; locked: boolean }[] = []
  const result = new Map<string, EdgeGeometry>()
  const pending: { edge: GeometryEdge; source: EdgeEnd; target: EdgeEnd; points: Point[]; path?: string; handle?: Point }[] = []

  for (const edge of ordered) {
    const pair = ends.get(edge.id)
    if (!pair) continue
    const source = placeEnd(pair[0])
    const target = placeEnd(pair[1])
    if (edge.routing === "straight") {
      const points = [{ x: source.x, y: source.y }, { x: target.x, y: target.y }]
      pending.push({ edge, source, target, points })
      routed.push({ points, bounds: boundsOfPoints(points) })
    } else if (edge.routing === "curved") {
      const curve = curvedGeometry(source, target, edge.bend)
      pending.push({ edge, source, target, points: curve.points, path: curve.path, handle: curve.handle })
      routed.push({ points: curve.points, bounds: boundsOfPoints(curve.points) })
    } else {
      const points = elbowRoute(source, target, edge.bend, {
        obstacles,
        sourceId: edge.source,
        targetId: edge.target,
        sourceBox: pair[0].node.attach ?? pair[0].node.box,
        targetBox: pair[1].node.attach ?? pair[1].node.box,
        routed,
      })
      pending.push({ edge, source, target, points })
      routed.push({ points, bounds: boundsOfPoints(points) })
      elbows.push({ id: edge.id, points, locked: edge.bend !== undefined })
    }
  }
  spreadCorridors(elbows)

  for (const item of pending) {
    const { edge, source, target, points } = item
    let path = item.path
    let bendHandle: BendHandle | null = null
    if (edge.routing === "straight") {
      path = `M${source.x} ${source.y} L${target.x} ${target.y}`
    } else if (edge.routing === "curved") {
      bendHandle = { ...item.handle!, axis: "xy" }
    } else {
      path = roundedPath(points)
      const [first] = innerSegments(points)
      if (first !== undefined) {
        const a = points[first - 1]
        const b = points[first]
        bendHandle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, axis: Math.abs(a.x - b.x) < 0.01 ? "x" : "y" }
      }
    }
    result.set(edge.id, { source, target, points, path: path!, mid: pointAlong(points, 0.5), bendHandle })
  }
  return result
}

/**
 * The bend that puts a path's inner segment (or curve) through `point`,
 * relative to the midpoint of its ends (see `EdgeBend`).
 */
export function bendThrough(axis: BendHandle["axis"], source: Point, target: Point, point: Point): EdgeBend {
  const mid = { x: (source.x + target.x) / 2, y: (source.y + target.y) / 2 }
  const round = (value: number) => Math.round(value * 10) / 10
  if (axis === "xy") return { axis: "xy", x: round(point.x - mid.x), y: round(point.y - mid.y) }
  return axis === "x" ? { axis: "x", value: round(point.x - mid.x) } : { axis: "y", value: round(point.y - mid.y) }
}

/** A label this close to its line (flow units) snaps onto it (spec 50). */
export const LABEL_SNAP_DISTANCE = 12

/** Where a placed label's pill is centered: its point on the path, plus its offset. */
export function labelPositionPoint(points: readonly Point[], position: EdgeLabelPosition): Point {
  const on = pointAlong(points, position.at)
  return { x: on.x + position.offset.x, y: on.y + position.offset.y }
}

/** The label position for a pointer: on the line when close to it, free otherwise. */
export function labelPositionAt(points: readonly Point[], point: Point): EdgeLabelPosition {
  const near = nearestAlong(points, point)
  const at = Math.round(near.at * 1000) / 1000
  if (near.distance <= LABEL_SNAP_DISTANCE) return { at, offset: { x: 0, y: 0 } }
  return { at, offset: { x: Math.round(point.x - near.point.x), y: Math.round(point.y - near.point.y) } }
}

/** Two parallel segments closer than this (flow units) read as one line. */
const SHARED_GAP = 4

/**
 * Pairs of edges that run on top of each other (spec 50): a horizontal or
 * vertical stretch of each, closer than `SHARED_GAP` and overlapping by more
 * than `CORRIDOR_OVERLAP`, so they look like one line. Corridor spreading
 * prevents it for automatic paths; fixed ends and moved paths can still do it.
 */
export function overlappingEdges(layout: ReadonlyMap<string, EdgeGeometry>): [string, string][] {
  type Run = { id: string; vertical: boolean; at: number; from: number; to: number }
  const runs: Run[] = []
  for (const [id, geometry] of layout) {
    const points = geometry.points
    for (let index = 1; index < points.length; index += 1) {
      const a = points[index - 1]
      const b = points[index]
      if (Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) >= 0.01) {
        runs.push({ id, vertical: true, at: a.x, from: Math.min(a.y, b.y), to: Math.max(a.y, b.y) })
      } else if (Math.abs(a.y - b.y) < 0.01 && Math.abs(a.x - b.x) >= 0.01) {
        runs.push({ id, vertical: false, at: a.y, from: Math.min(a.x, b.x), to: Math.max(a.x, b.x) })
      }
    }
  }
  const pairs = new Map<string, [string, string]>()
  for (let i = 0; i < runs.length; i += 1) {
    for (let j = i + 1; j < runs.length; j += 1) {
      const [one, two] = [runs[i], runs[j]]
      if (one.id === two.id || one.vertical !== two.vertical) continue
      if (Math.abs(one.at - two.at) >= SHARED_GAP) continue
      if (Math.min(one.to, two.to) - Math.max(one.from, two.from) <= CORRIDOR_OVERLAP) continue
      const pair: [string, string] = one.id < two.id ? [one.id, two.id] : [two.id, one.id]
      pairs.set(pair.join("\n"), pair)
    }
  }
  return [...pairs.values()]
}
