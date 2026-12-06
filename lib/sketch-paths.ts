import rough from "roughjs"
import type { Drawable, Options } from "roughjs/bin/core"

import type { NodeShape } from "@/types/canvas"

/**
 * Hand-drawn outlines for the canvas Sketch style, computed with rough.js as
 * SVG path data. Each shape is seeded by its node (or edge) ID, so the same
 * element always gets the same strokes: nothing "jitters" between renders,
 * on other screens or after a reload.
 *
 * Results are memoized per (id, shape, size), everything the geometry
 * depends on. Colors are not part of the paths: the renderer paints them
 * with the palette's CSS variables, so a palette or theme change reuses the
 * cached paths instead of drawing them again. Dragging a node changes none
 * of these, so it never recomputes.
 */

/** Path data of a sketched shape: its fill area and its strokes. */
export interface SketchPaths {
  /** Solid fill area (no stroke). Empty when the shape has no fill. */
  fill: string
  /** Outline strokes, drawn twice slightly apart like a pen sketch. */
  stroke: string
}

/** Low roughness, solid soft fill (hachure off). */
const SHAPE_OPTIONS: Options = {
  roughness: 1,
  bowing: 1,
  strokeWidth: 1.5,
  // Placeholder colors: only the path data is used.
  stroke: "currentColor",
  fill: "currentColor",
  fillStyle: "solid",
}

const EDGE_OPTIONS: Options = {
  roughness: 0.8,
  bowing: 0.6,
  strokeWidth: 1.5,
  stroke: "currentColor",
}

/** Decimals kept in path data: enough for crisp lines, small strings. */
const PRECISION = 2

/** Entries kept per cache; well above a 200-node canvas. */
const CACHE_LIMIT = 2000

const generator = rough.generator()

/** A stable rough.js seed (a positive 31-bit integer) from an ID (FNV-1a). */
export function seedOf(id: string): number {
  let hash = 0x811c9dc5
  for (let index = 0; index < id.length; index++) {
    hash ^= id.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  // rough.js treats 0 as "random".
  return (hash >>> 1) || 1
}

/** A Map that forgets its oldest entries past `CACHE_LIMIT`. */
class LruCache<V> {
  private entries = new Map<string, V>()

  get(key: string): V | undefined {
    const value = this.entries.get(key)
    if (value !== undefined) {
      // Refresh its position: most recently used last.
      this.entries.delete(key)
      this.entries.set(key, value)
    }
    return value
  }

  set(key: string, value: V) {
    this.entries.set(key, value)
    if (this.entries.size > CACHE_LIMIT) {
      const oldest = this.entries.keys().next().value
      if (oldest !== undefined) this.entries.delete(oldest)
    }
  }
}

const shapeCache = new LruCache<SketchPaths>()
const edgeCache = new LruCache<string>()

function roundedRectPath(width: number, height: number, radius: number): string {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2))
  return [
    `M${r} 0 H${width - r}`,
    `A${r} ${r} 0 0 1 ${width} ${r} V${height - r}`,
    `A${r} ${r} 0 0 1 ${width - r} ${height} H${r}`,
    `A${r} ${r} 0 0 1 0 ${height - r} V${r}`,
    `A${r} ${r} 0 0 1 ${r} 0 Z`,
  ].join(" ")
}

/** The rough.js drawables of a shape in a `width` × `height` box. */
function drawShape(
  shape: NodeShape,
  width: number,
  height: number,
  options: Options,
): Drawable[] {
  const w = width
  const h = height
  switch (shape) {
    case "rectangle":
      return [generator.path(roundedRectPath(w, h, Math.min(12, w / 4, h / 4)), options)]
    case "pill":
      return [generator.path(roundedRectPath(w, h, Math.min(w, h) / 2), options)]
    case "circle":
      return [generator.ellipse(w / 2, h / 2, w, h, options)]
    case "diamond":
      return [
        generator.polygon(
          [
            [w / 2, 0],
            [w, h / 2],
            [w / 2, h],
            [0, h / 2],
          ],
          options,
        ),
      ]
    case "hexagon":
      return [
        generator.polygon(
          [
            [w * 0.25, 0],
            [w * 0.75, 0],
            [w, h / 2],
            [w * 0.75, h],
            [w * 0.25, h],
            [0, h / 2],
          ],
          options,
        ),
      ]
    case "cylinder": {
      // Same outline as the Clean cylinder: a body with rounded ends and the
      // front half of the top ellipse as the rim.
      const rx = w / 2
      const ry = h * 0.1
      const body = `M0 ${ry} A${rx} ${ry} 0 0 1 ${w} ${ry} V${h - ry} A${rx} ${ry} 0 0 1 0 ${h - ry} Z`
      const rim = `M0 ${ry} A${rx} ${ry} 0 0 0 ${w} ${ry}`
      return [
        generator.path(body, options),
        generator.path(rim, { ...options, fill: undefined }),
      ]
    }
    case "queue": {
      // The cylinder on its side, like the Clean queue: rounded ends left
      // and right, and the right-hand rim.
      const rx = w * 0.1
      const ry = h / 2
      const body = `M${rx} 0 H${w - rx} A${rx} ${ry} 0 0 1 ${w - rx} ${h} H${rx} A${rx} ${ry} 0 0 1 ${rx} 0 Z`
      const rim = `M${w - rx} 0 A${rx} ${ry} 0 0 0 ${w - rx} ${h}`
      return [
        generator.path(body, options),
        generator.path(rim, { ...options, fill: undefined }),
      ]
    }
  }
}

function collect(drawables: Drawable[]): SketchPaths {
  const fill: string[] = []
  const stroke: string[] = []
  for (const drawable of drawables) {
    for (const set of drawable.sets) {
      const d = generator.opsToPath(set, PRECISION)
      // Hachure is off, so there are no `fillSketch` sets.
      if (set.type === "fillPath") fill.push(d)
      else if (set.type === "path") stroke.push(d)
    }
  }
  return { fill: fill.join(" "), stroke: stroke.join(" ") }
}

/**
 * The sketched outline of node `id`, drawn in a box of the given size (in
 * pixels, origin top-left). Memoized; sizes are rounded to whole pixels.
 */
export function sketchShapePaths(
  id: string,
  shape: NodeShape,
  width: number,
  height: number,
): SketchPaths {
  const w = Math.max(1, Math.round(width))
  const h = Math.max(1, Math.round(height))
  const key = `${id}|${shape}|${w}|${h}`
  const cached = shapeCache.get(key)
  if (cached) return cached
  const paths = collect(drawShape(shape, w, h, { ...SHAPE_OPTIONS, seed: seedOf(id) }))
  shapeCache.set(key, paths)
  return paths
}

/** A sketched stroke following the SVG path `d` (an edge). Memoized. */
export function sketchEdgePath(id: string, d: string): string {
  const key = `${id}|${d}`
  const cached = edgeCache.get(key)
  if (cached !== undefined) return cached
  const path = collect([
    generator.path(d, { ...EDGE_OPTIONS, seed: seedOf(id) }),
  ]).stroke
  edgeCache.set(key, path)
  return path
}
