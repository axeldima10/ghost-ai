/**
 * Alignment guides while dragging (spec 43): when an edge or the center of
 * the dragged item comes within a few pixels of a neighbor's edge or center,
 * the item snaps onto it and a guide line shows the alignment. Pure geometry
 * in canvas coordinates.
 */

export interface GuideBox {
  x: number
  y: number
  width: number
  height: number
}

/** A guide line: vertical at `x = at` or horizontal at `y = at`, from `from` to `to`. */
export interface AlignmentGuide {
  orientation: "vertical" | "horizontal"
  at: number
  from: number
  to: number
}

export interface Alignment {
  /** The dragged box's top-left corner after snapping. */
  x: number
  y: number
  guides: AlignmentGuide[]
}

/** Start, center and end of a box on one axis. */
function linesOf(start: number, size: number): number[] {
  return [start, start + size / 2, start + size]
}

/** The smallest move (within `threshold`) that puts one of `lines` on a neighbor line. */
function nearestShift(lines: number[], targets: number[][], threshold: number): number | null {
  let best: number | null = null
  for (const neighbor of targets) {
    for (const target of neighbor) {
      for (const line of lines) {
        const shift = target - line
        if (Math.abs(shift) <= threshold && (best === null || Math.abs(shift) < Math.abs(best))) {
          best = shift
        }
      }
    }
  }
  return best
}

const SAME_LINE = 0.5

/**
 * Snaps `moving` onto its neighbors on each axis independently and returns
 * the guides for every line that then matches a neighbor's.
 */
export function alignToNeighbors(
  moving: GuideBox,
  neighbors: readonly GuideBox[],
  threshold: number,
): Alignment {
  const xShift = nearestShift(
    linesOf(moving.x, moving.width),
    neighbors.map((box) => linesOf(box.x, box.width)),
    threshold,
  )
  const yShift = nearestShift(
    linesOf(moving.y, moving.height),
    neighbors.map((box) => linesOf(box.y, box.height)),
    threshold,
  )
  const x = moving.x + (xShift ?? 0)
  const y = moving.y + (yShift ?? 0)
  const guides: AlignmentGuide[] = []

  if (xShift !== null) {
    for (const line of linesOf(x, moving.width)) {
      const matching = neighbors.filter((box) =>
        linesOf(box.x, box.width).some((other) => Math.abs(other - line) < SAME_LINE),
      )
      if (matching.length === 0) continue
      guides.push({
        orientation: "vertical",
        at: line,
        from: Math.min(y, ...matching.map((box) => box.y)),
        to: Math.max(y + moving.height, ...matching.map((box) => box.y + box.height)),
      })
    }
  }
  if (yShift !== null) {
    for (const line of linesOf(y, moving.height)) {
      const matching = neighbors.filter((box) =>
        linesOf(box.y, box.height).some((other) => Math.abs(other - line) < SAME_LINE),
      )
      if (matching.length === 0) continue
      guides.push({
        orientation: "horizontal",
        at: line,
        from: Math.min(x, ...matching.map((box) => box.x)),
        to: Math.max(x + moving.width, ...matching.map((box) => box.x + box.width)),
      })
    }
  }
  return { x, y, guides }
}
