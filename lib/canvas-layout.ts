import {
  DEFAULT_SHAPE_SIZES,
  MIN_NODE_SIZE,
  type ShapeSize,
} from "@/lib/canvas-shapes"
import type { NodeBox } from "@/lib/canvas-edges"
import type { NodeShape } from "@/types/canvas"

// Layout and spacing rules for generated diagrams (starter templates and the
// AI design agent): nodes sit on a grid of cell centers, positions snap to a
// fine grid, sizes stay within bounds, and nodes never overlap.

/** Distance between grid cell centers, in canvas units. */
export const GRID_X = 240
export const GRID_Y = 160

/** Positions and sizes snap to multiples of this. */
export const SNAP_STEP = 20

/** Smallest empty space kept between two nodes. */
export const NODE_GAP = 40

/** Largest size a generated node may have. */
export const MAX_NODE_SIZE: ShapeSize = { width: 480, height: 320 }

/** How many grid cells away from the requested spot to look for room. */
const MAX_SEARCH_RINGS = 6

export interface Point {
  x: number
  y: number
}

export function snap(value: number): number {
  return Math.round(value / SNAP_STEP) * SNAP_STEP
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/**
 * A node size within `MIN_NODE_SIZE`..`MAX_NODE_SIZE`, snapped; missing or
 * invalid sides fall back to the shape's default size.
 */
export function normalizeSize(
  shape: NodeShape,
  width?: number,
  height?: number,
): ShapeSize {
  const fallback = DEFAULT_SHAPE_SIZES[shape]
  const pick = (value: number | undefined, base: number, min: number, max: number) =>
    value === undefined || !Number.isFinite(value) || value <= 0
      ? base
      : clamp(snap(value), min, max)
  return {
    width: pick(width, fallback.width, MIN_NODE_SIZE.width, MAX_NODE_SIZE.width),
    height: pick(height, fallback.height, MIN_NODE_SIZE.height, MAX_NODE_SIZE.height),
  }
}

/**
 * Top-left corner of a box of `size` centered on `center`. The center (not
 * the corner) snaps, so nodes of different sizes in one row or column stay
 * centered on each other, as in the starter templates.
 */
export function topLeftFromCenter(center: Point, size: ShapeSize): Point {
  return {
    x: snap(center.x) - size.width / 2,
    y: snap(center.y) - size.height / 2,
  }
}

export function centerOfBox(box: NodeBox): Point {
  return {
    x: box.position.x + (box.width ?? 0) / 2,
    y: box.position.y + (box.height ?? 0) / 2,
  }
}

/** Whether two boxes are closer than `NODE_GAP` on both axes. */
function tooClose(a: NodeBox, b: NodeBox): boolean {
  const aw = a.width ?? 0
  const ah = a.height ?? 0
  const bw = b.width ?? 0
  const bh = b.height ?? 0
  return (
    a.position.x < b.position.x + bw + NODE_GAP &&
    b.position.x < a.position.x + aw + NODE_GAP &&
    a.position.y < b.position.y + bh + NODE_GAP &&
    b.position.y < a.position.y + ah + NODE_GAP
  )
}

/**
 * The top-left corner closest to `desired` (in whole grid cells) where a box
 * of `size` keeps `NODE_GAP` from every box in `others`. Falls back to
 * `desired` when the neighborhood is full.
 */
export function findFreePosition(
  desired: Point,
  size: ShapeSize,
  others: readonly NodeBox[],
): Point {
  const fits = (position: Point) =>
    !others.some((other) => tooClose({ position, ...size }, other))

  if (fits(desired)) return desired

  for (let ring = 1; ring <= MAX_SEARCH_RINGS; ring++) {
    const candidates: Point[] = []
    for (let col = -ring; col <= ring; col++) {
      for (let row = -ring; row <= ring; row++) {
        if (Math.max(Math.abs(col), Math.abs(row)) !== ring) continue
        candidates.push({ x: desired.x + col * GRID_X, y: desired.y + row * GRID_Y })
      }
    }
    candidates.sort(
      (a, b) =>
        Math.hypot(a.x - desired.x, a.y - desired.y) -
        Math.hypot(b.x - desired.x, b.y - desired.y),
    )
    const free = candidates.find(fits)
    if (free) return free
  }
  return desired
}
