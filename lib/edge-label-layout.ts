/**
 * Where connection labels go (spec 38a), so they never tangle with the
 * arrows. Pure: the same snapshot gives the same placement on every client,
 * and nothing is saved.
 *
 * A label is placed on its connection's drawn path, in this order:
 *
 * 1. on a horizontal stretch long enough for it (its background covers
 *    the line, as before);
 * 2. beside a vertical stretch, never across it;
 * 3. above, below or beside the path.
 *
 * A candidate is refused when it overlaps a component, a note, a zone
 * title or a label already placed, and avoided when it crosses another
 * connection's line. Labels are placed selected first, then widest first,
 * then by ID.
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

/** Which rule placed a label (3 includes "nothing was free"). */
export type LabelPlace = 1 | 2 | 3

export interface LabelInput {
  id: string
  /** The drawn path, as SVG path data (React Flow's helpers). */
  path: string
  /** The whole label: the pill and, under it, the note. */
  width: number
  height: number
  /** The pill alone (its center is the placed point). */
  pillHeight: number
  /** Placed before the others (the selected connection). */
  first?: boolean
}

export interface LabelPlacement {
  /** The pill's center, in flow coordinates. */
  x: number
  y: number
  place: LabelPlace
  /** No candidate was free: this one overlaps the least. */
  crowded: boolean
}

/**
 * The widest a connection label (its pill, and its note) is drawn, in
 * pixels; longer text is cut with "…" (spec 38a).
 */
export const EDGE_LABEL_MAX_WIDTH = 280

/** Room kept clear on each side of a label on its line, and around boxes. */
const LINE_MARGIN = 12
const BESIDE_GAP = 8
const AROUND_GAP = 6
const OBSTACLE_PAD = 4
/** Path kept clear at the start and at the arrowhead. */
const START_CLEAR = 4
const END_CLEAR = 12
/** Stretches flatter than this count as horizontal, steeper as vertical. */
const FLAT = Math.tan((20 * Math.PI) / 180)
/** Step between candidates along a stretch. */
const SLIDE = 16
/** How many steps of `SLIDE` the last candidates go away from the path. */
const FAR_STEPS = 8
/** Two lines closer than this are drawn over each other. */
const SHARED = 1.5

/**
 * The path's points: lines as they are, curves sampled (`detail` times more
 * finely for large drawings).
 */
export function pathPoints(path: string, detail = 1): Point[] {
  const tokens = path.match(/[MLQCmlqc]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) ?? []
  const points: Point[] = []
  let command = "M"
  let index = 0
  const read = () => Number(tokens[index++])
  const last = () => points.at(-1) ?? { x: 0, y: 0 }
  while (index < tokens.length) {
    const token = tokens[index]
    if (/^[A-Za-z]$/.test(token)) {
      command = token.toUpperCase()
      index += 1
      continue
    }
    if (command === "M" || command === "L") {
      points.push({ x: read(), y: read() })
    } else if (command === "Q") {
      const from = last()
      const control = { x: read(), y: read() }
      const to = { x: read(), y: read() }
      for (let step = 1; step <= 4 * detail; step += 1) {
        const t = step / (4 * detail)
        const a = (1 - t) ** 2
        const b = 2 * (1 - t) * t
        const c = t * t
        points.push({ x: a * from.x + b * control.x + c * to.x, y: a * from.y + b * control.y + c * to.y })
      }
    } else if (command === "C") {
      const from = last()
      const one = { x: read(), y: read() }
      const two = { x: read(), y: read() }
      const to = { x: read(), y: read() }
      for (let step = 1; step <= 24 * detail; step += 1) {
        const t = step / (24 * detail)
        const a = (1 - t) ** 3
        const b = 3 * (1 - t) ** 2 * t
        const c = 3 * (1 - t) * t * t
        const d = t ** 3
        points.push({
          x: a * from.x + b * one.x + c * two.x + d * to.x,
          y: a * from.y + b * one.y + c * two.y + d * to.y,
        })
      }
    } else {
      index += 1
    }
  }
  return points.filter((point, at) => at === 0 || point.x !== points[at - 1].x || point.y !== points[at - 1].y)
}

/** A straight stretch of the path, flat or steep. */
interface Stretch {
  kind: "flat" | "steep"
  from: Point
  to: Point
  length: number
}

function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y)
}

/** The points between `start` and `end` (lengths along the path). */
function trimmed(points: Point[], start: number, end: number): Point[] {
  const out: Point[] = []
  let walked = 0
  for (let index = 1; index < points.length; index += 1) {
    const a = points[index - 1]
    const b = points[index]
    const length = distance(a, b)
    const from = Math.max(start - walked, 0)
    const to = Math.min(end - walked, length)
    if (to > from && length > 0) {
      const at = (value: number) => ({ x: a.x + ((b.x - a.x) * value) / length, y: a.y + ((b.y - a.y) * value) / length })
      if (out.length === 0) out.push(at(from))
      out.push(at(to))
    }
    walked += length
  }
  return out
}

function pathLength(points: Point[]): number {
  let total = 0
  for (let index = 1; index < points.length; index += 1) total += distance(points[index - 1], points[index])
  return total
}

/** Runs of flat or steep pieces, joined, with their ends. */
function stretchesOf(points: Point[]): Stretch[] {
  const stretches: Stretch[] = []
  for (let index = 1; index < points.length; index += 1) {
    const a = points[index - 1]
    const b = points[index]
    const dx = Math.abs(b.x - a.x)
    const dy = Math.abs(b.y - a.y)
    const kind = dy <= dx * FLAT ? "flat" : dx <= dy * FLAT ? "steep" : null
    const previous = stretches.at(-1)
    if (kind && previous && previous.kind === kind && previous.to === a) {
      previous.to = b
      previous.length += distance(a, b)
    } else if (kind) {
      stretches.push({ kind, from: a, to: b, length: distance(a, b) })
    }
  }
  return stretches
}

/** Offsets from a stretch's middle, nearest first, keeping `room` inside it. */
function slides(length: number, room: number): number[] {
  const free = (length - room) / 2
  if (free < 0) return []
  const offsets = [0]
  for (let offset = SLIDE; offset < free; offset += SLIDE) offsets.push(offset, -offset)
  // And flush with each end, where the room is.
  if (free > 0) offsets.push(free, -free)
  return offsets
}

interface Candidate {
  x: number
  y: number
  place: LabelPlace
}

function candidatesOf(label: LabelInput, points: Point[]): Candidate[] {
  const total = pathLength(points)
  const kept = total > START_CLEAR + END_CLEAR + 8 ? trimmed(points, START_CLEAR, total - END_CLEAR) : points
  const stretches = stretchesOf(kept)
  const middle = pointAlong(points, total / 2)
  const byCloseness = (a: Stretch, b: Stretch) =>
    b.length - a.length || distance(midOf(a), middle) - distance(midOf(b), middle)
  const out: Candidate[] = []
  // 1. On a flat stretch that fits.
  for (const stretch of stretches.filter((item) => item.kind === "flat").sort(byCloseness)) {
    const center = midOf(stretch)
    const sign = Math.sign(stretch.to.x - stretch.from.x) || 1
    for (const offset of slides(stretch.length, label.width + LINE_MARGIN * 2)) {
      const x = center.x + offset * sign
      const t = stretch.to.x === stretch.from.x ? 0.5 : (x - stretch.from.x) / (stretch.to.x - stretch.from.x)
      out.push({ x, y: stretch.from.y + (stretch.to.y - stretch.from.y) * t, place: 1 })
    }
  }
  // 2. Beside a steep stretch.
  for (const stretch of stretches.filter((item) => item.kind === "steep").sort(byCloseness)) {
    const center = midOf(stretch)
    const sign = Math.sign(stretch.to.y - stretch.from.y) || 1
    for (const offset of slides(stretch.length, label.height + LINE_MARGIN)) {
      const y = center.y + offset * sign
      const t = stretch.to.y === stretch.from.y ? 0.5 : (y - stretch.from.y) / (stretch.to.y - stretch.from.y)
      const x = stretch.from.x + (stretch.to.x - stretch.from.x) * t
      const pillY = y - (label.height - label.pillHeight) / 2
      out.push({ x: x + BESIDE_GAP + label.width / 2, y: pillY, place: 2 })
      out.push({ x: x - BESIDE_GAP - label.width / 2, y: pillY, place: 2 })
    }
  }
  // 3. Around the path.
  for (const share of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]) {
    const at = pointAlong(points, total * share)
    out.push(
      { x: at.x, y: at.y - AROUND_GAP - label.height + label.pillHeight / 2, place: 3 },
      { x: at.x, y: at.y + AROUND_GAP + label.pillHeight / 2, place: 3 },
      { x: at.x + BESIDE_GAP + label.width / 2, y: at.y, place: 3 },
      { x: at.x - BESIDE_GAP - label.width / 2, y: at.y, place: 3 },
    )
  }
  // Still nothing: further above and below the middle, clear of the ends.
  for (let step = 1; step <= FAR_STEPS; step += 1) {
    const away = AROUND_GAP + step * SLIDE
    out.push(
      { x: middle.x, y: middle.y - away - label.height + label.pillHeight / 2, place: 3 },
      { x: middle.x, y: middle.y + away + label.pillHeight / 2, place: 3 },
    )
  }
  return out
}

function midOf(stretch: Stretch): Point {
  return { x: (stretch.from.x + stretch.to.x) / 2, y: (stretch.from.y + stretch.to.y) / 2 }
}

function pointAlong(points: Point[], wanted: number): Point {
  let walked = 0
  for (let index = 1; index < points.length; index += 1) {
    const a = points[index - 1]
    const b = points[index]
    const length = distance(a, b)
    if (walked + length >= wanted && length > 0) {
      const t = (wanted - walked) / length
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
    }
    walked += length
  }
  return points.at(-1) ?? { x: 0, y: 0 }
}

/** The label's box when its pill is centered on `at`. */
export function labelBox(label: Pick<LabelInput, "width" | "height" | "pillHeight">, at: Point): Box {
  return { x: at.x - label.width / 2, y: at.y - label.pillHeight / 2, width: label.width, height: label.height }
}

function overlapArea(a: Box, b: Box, pad: number): number {
  const width = Math.min(a.x + a.width, b.x + b.width + pad) - Math.max(a.x, b.x - pad)
  const height = Math.min(a.y + a.height, b.y + b.height + pad) - Math.max(a.y, b.y - pad)
  return width > 0 && height > 0 ? width * height : 0
}

/** Whether the segment a → b passes through the box. */
export function segmentHitsBox(a: Point, b: Point, box: Box): boolean {
  return clipToBox(a, b, box) !== null
}

/** The part of the segment a → b inside the box (Liang–Barsky), or null. */
function clipToBox(a: Point, b: Point, box: Box): [Point, Point] | null {
  let t0 = 0
  let t1 = 1
  const dx = b.x - a.x
  const dy = b.y - a.y
  const checks: [number, number][] = [
    [-dx, a.x - box.x],
    [dx, box.x + box.width - a.x],
    [-dy, a.y - box.y],
    [dy, box.y + box.height - a.y],
  ]
  for (const [p, q] of checks) {
    if (p === 0) {
      if (q < 0) return null
    } else {
      const r = q / p
      if (p < 0) t0 = Math.max(t0, r)
      else t1 = Math.min(t1, r)
      if (t0 > t1) return null
    }
  }
  return [
    { x: a.x + dx * t0, y: a.y + dy * t0 },
    { x: a.x + dx * t1, y: a.y + dy * t1 },
  ]
}

function boundsOf(points: Point[]): Box {
  const xs = points.map((point) => point.x)
  const ys = points.map((point) => point.y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }
}

/** How far `point` is from the segment a → b. */
function distanceToSegment(point: Point, a: Point, b: Point): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const lengthSquared = dx * dx + dy * dy
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared))
  return Math.hypot(point.x - (a.x + dx * t), point.y - (a.y + dy * t))
}

/** Whether a point lies on the polyline (within a pixel and a half). */
function onLine(point: Point, points: readonly Point[]): boolean {
  for (let index = 1; index < points.length; index += 1) {
    if (distanceToSegment(point, points[index - 1], points[index]) <= SHARED) return true
  }
  return false
}

/**
 * Whether another connection's line crosses the box. Pieces drawn over the
 * label's own line (two connections sharing a trunk) do not count: they are
 * one line on screen.
 */
function crossesLine(box: Box, points: Point[], bounds: Box, own?: readonly Point[]): boolean {
  if (overlapArea(box, bounds, 1) === 0) return false
  for (let index = 1; index < points.length; index += 1) {
    const inside = clipToBox(points[index - 1], points[index], box)
    if (!inside) continue
    const [a, b] = inside
    if (own && onLine(a, own) && onLine(b, own) && onLine({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, own)) continue
    return true
  }
  return false
}

/**
 * Places every label. `obstacles` are the boxes no label may cover:
 * components, notes, shapes and zone titles (not zone bodies).
 */
export function placeLabels(labels: readonly LabelInput[], obstacles: readonly Box[]): Map<string, LabelPlacement> {
  const lines = new Map(
    labels.map((label) => {
      const points = pathPoints(label.path)
      return [label.id, { points, bounds: points.length > 0 ? boundsOf(points) : { x: 0, y: 0, width: 0, height: 0 } }]
    }),
  )
  // Only what is near a candidate is tested (a 150-connection canvas
  // re-places every frame while a component is dragged).
  const boxes = new Grid<Box>()
  for (const obstacle of obstacles) boxes.add(obstacle, obstacle)
  const lineGrid = new Grid<string>()
  for (const label of labels) {
    const line = lines.get(label.id)!
    if (line.points.length > 1) lineGrid.add(line.bounds, label.id)
  }
  const order = [...labels].sort(
    (a, b) => Number(b.first ?? false) - Number(a.first ?? false) || b.width - a.width || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  )
  const result = new Map<string, LabelPlacement>()
  for (const label of order) {
    const own = lines.get(label.id)!
    // A connection without a label (width 0) is only a line to avoid.
    if (own.points.length < 2 || label.width <= 0) continue
    let free: Candidate | null = null
    let freeOfBoxes: Candidate | null = null
    let least: { candidate: Candidate; overlap: number } | null = null
    for (const candidate of candidatesOf(label, own.points)) {
      const box = labelBox(label, candidate)
      let overlap = 0
      for (const other of boxes.near(box, OBSTACLE_PAD)) overlap += overlapArea(box, other, OBSTACLE_PAD)
      if (overlap > 0) {
        if (!least || overlap < least.overlap) least = { candidate, overlap }
        continue
      }
      let crosses = false
      for (const otherId of lineGrid.near(box, 1)) {
        if (otherId === label.id) continue
        const line = lines.get(otherId)!
        // A connection that meets this one at the same handle forks
        // off this line: on its own trunk, the label may cover the fork.
        if (candidate.place === 1 && sameEnd(own.points, line.points)) continue
        if (line.points.length > 1 && crossesLine(box, line.points, line.bounds, own.points)) {
          crosses = true
          break
        }
      }
      // Beside its own line, a label must not cover it either.
      if (!crosses && candidate.place !== 1 && crossesLine(shrink(box, 1), own.points, own.bounds)) crosses = true
      if (!crosses) {
        free = candidate
        break
      }
      freeOfBoxes ??= candidate
    }
    const chosen = free ?? freeOfBoxes ?? least?.candidate
    if (!chosen) continue
    const placedBox = labelBox(label, chosen)
    boxes.add(placedBox, placedBox)
    result.set(label.id, { x: chosen.x, y: chosen.y, place: chosen.place, crowded: free === null })
  }
  return result
}

/** Side of a `Grid` cell, in flow pixels. */
const CELL = 256

/** Items filed by the cells their box covers, to find the ones near a box. */
class Grid<Item> {
  private cells = new Map<string, Item[]>()

  add(box: Box, item: Item) {
    for (const key of this.keys(box, 0)) {
      const cell = this.cells.get(key)
      if (cell) cell.push(item)
      else this.cells.set(key, [item])
    }
  }

  /** Every item whose cells meet the box grown by `pad`, once, in insertion order per cell. */
  near(box: Box, pad: number): Set<Item> {
    const found = new Set<Item>()
    for (const key of this.keys(box, pad)) {
      for (const item of this.cells.get(key) ?? []) found.add(item)
    }
    return found
  }

  private *keys(box: Box, pad: number) {
    const left = Math.floor((box.x - pad) / CELL)
    const right = Math.floor((box.x + box.width + pad) / CELL)
    const top = Math.floor((box.y - pad) / CELL)
    const bottom = Math.floor((box.y + box.height + pad) / CELL)
    for (let column = left; column <= right; column += 1) {
      for (let row = top; row <= bottom; row += 1) yield `${column}:${row}`
    }
  }
}

/** Whether two lines share an end (they meet at one handle). */
function sameEnd(a: readonly Point[], b: readonly Point[]): boolean {
  const ends = (line: readonly Point[]) => [line[0], line.at(-1)].filter((point) => point !== undefined)
  return ends(a).some((p) => ends(b).some((q) => distance(p, q) <= SHARED))
}

function shrink(box: Box, by: number): Box {
  return { x: box.x + by, y: box.y + by, width: Math.max(box.width - by * 2, 0), height: Math.max(box.height - by * 2, 0) }
}

/**
 * The box of a zone's title (`canvas-zone.tsx`: 8 px in from the top-left
 * corner, an icon and the uppercase title), estimated from its text so
 * every client gets the same box. Labels avoid it; the zone's outline may
 * be crossed.
 */
export function zoneTitleBox(zone: Box, title: string): Box {
  const width = Math.min(ZONE_TITLE_CHROME + title.length * ZONE_TITLE_CHAR, Math.max(zone.width - 16, 0))
  return { x: zone.x + 8, y: zone.y + 8, width, height: ZONE_TITLE_HEIGHT }
}

/** Padding, icon and gap of a zone title; width of an uppercase character; height. */
const ZONE_TITLE_CHROME = 36
const ZONE_TITLE_CHAR = 8.2
const ZONE_TITLE_HEIGHT = 24

/** A label the user placed (spec 50): its pill's center. */
export interface FixedLabel {
  id: string
  x: number
  y: number
  width: number
  height: number
  pillHeight: number
}

/**
 * 38a placement with labels the user placed (spec 50): those stay where they
 * are (place 1) and are obstacles the automatic labels move out of the way of.
 */
export function placeLabelsAround(
  labels: readonly LabelInput[],
  fixed: readonly FixedLabel[],
  obstacles: readonly Box[],
): Map<string, LabelPlacement> {
  const boxes = fixed
    .filter((label) => label.width > 0)
    .map((label) => ({
      x: label.x - label.width / 2,
      y: label.y - label.pillHeight / 2,
      width: label.width,
      height: label.height,
    }))
  const result = placeLabels(labels, [...obstacles, ...boxes])
  for (const label of fixed) result.set(label.id, { x: label.x, y: label.y, place: 1, crowded: false })
  return result
}
