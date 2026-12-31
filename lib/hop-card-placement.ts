export interface Box {
  x: number
  y: number
  width: number
  height: number
}

/** Where the explanation card goes, in the diagram's viewport units. */
export interface HopCardPlacement {
  x: number
  y: number
  /** The card's side the arrow is on: it points at the step's target. */
  side: "top" | "bottom" | "left" | "right"
  /** The arrow's position along that side, from the card's corner. */
  arrow: number
}

/** Room under a component for its name (`LABEL_SIZE` × 1.45, and some). */
const LABEL_ROOM = 10
const GAP = 5
const MARGIN = 3
/** Keeps the arrow away from the card's rounded corners. */
const ARROW_INSET = 9

/** Room around the card, in the viewport's units. */
export interface HopCardSpacing {
  /** Under the target, for its name. */
  labelRoom: number
  /** Between the card and the target. */
  gap: number
  /** Between the card and the viewport's edge. */
  margin: number
  /** Between the arrow and the card's corners. */
  arrowInset: number
}

/** The home page's example: a 320-unit wide viewport. */
const DEMO_SPACING: HopCardSpacing = {
  labelRoom: LABEL_ROOM,
  gap: GAP,
  margin: MARGIN,
  arrowInset: ARROW_INSET,
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), Math.max(min, max))
}

function overlap(a: Box, b: Box): number {
  const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
  const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
  return width > 0 && height > 0 ? width * height : 0
}

/** A component's box with its name under it. */
function withLabel(box: Box, labelWidth: number): Box {
  const width = Math.max(box.width, labelWidth)
  return { x: box.x + box.width / 2 - width / 2, y: box.y, width, height: box.height + LABEL_ROOM }
}

/**
 * Places the explanation card next to the component the request reaches
 * (spec 52a): below it, above, right or left, whichever stays inside the
 * diagram, never covers the two lit components, and hides the fewest others.
 * All sizes in viewport units (`DemoDiagram`'s `VIEWPORT`, or the video's
 * frame with its own `spacing`, spec 49). `avoid` holds boxes that matter as
 * much as the lit components, such as another card.
 */
export function placeHopCard({
  target,
  source,
  others,
  card,
  viewport,
  avoid = [],
  spacing = DEMO_SPACING,
}: {
  target: Box
  source: Box
  others: Box[]
  card: { width: number; height: number }
  viewport: { width: number; height: number }
  avoid?: Box[]
  spacing?: HopCardSpacing
}): HopCardPlacement {
  const { labelRoom, gap, margin, arrowInset } = spacing
  const { width, height } = card
  const centerX = target.x + target.width / 2
  const centerY = target.y + target.height / 2
  const fitX = (x: number) => clamp(x, margin, viewport.width - margin - width)
  const fitY = (y: number) => clamp(y, margin, viewport.height - margin - height)

  // Each side, with the card centred on the component or hanging to one
  // side of it (the arrow stays on the component).
  const shifts = [0.5, arrowInset * 2, -arrowInset * 2]
  const across = (center: number, size: number, shift: number) =>
    shift === 0.5 ? center - size / 2 : shift > 0 ? center - shift : center - shift - size
  const candidates: (Omit<HopCardPlacement, "arrow"> & { rank: number })[] = shifts.flatMap(
    (shift, index) => [
      { side: "top" as const, x: fitX(across(centerX, width, shift)), y: target.y + target.height + labelRoom + gap, rank: index },
      { side: "bottom" as const, x: fitX(across(centerX, width, shift)), y: target.y - gap - height, rank: 0.5 + index },
      { side: "left" as const, x: target.x + target.width + gap, y: fitY(across(centerY, height, shift)), rank: 1 + index },
      { side: "right" as const, x: target.x - gap - width, y: fitY(across(centerY, height, shift)), rank: 1.5 + index },
    ],
  )
  const lit = [target, source, ...avoid]
  const scored = candidates.map((candidate) => {
    const box = { x: candidate.x, y: candidate.y, width, height }
    const inside = overlap(box, {
      x: margin,
      y: margin,
      width: viewport.width - margin * 2,
      height: viewport.height - margin * 2,
    })
    const outside = width * height - inside
    const coversLit = lit.reduce((sum, item) => sum + overlap(box, item), 0)
    const hidden = others.reduce((sum, item) => sum + overlap(box, item), 0)
    // Over a lit component is the worst, then out of the diagram: a sliver
    // over the edge beats hiding the step.
    const penalty = coversLit * 1e3 + outside * 60
    return { candidate, score: penalty + hidden + candidate.rank * 25 }
  })
  const { candidate } = scored.reduce((best, item) => (item.score < best.score ? item : best))
  const placement = { side: candidate.side, x: candidate.x, y: candidate.y }
  const along =
    placement.side === "top" || placement.side === "bottom"
      ? clamp(centerX - placement.x, arrowInset, width - arrowInset)
      : clamp(centerY - placement.y, arrowInset, height - arrowInset)
  return { ...placement, arrow: along }
}

/** Boxes for `placeHopCard`, names included. */
export function cardObstacles(box: Box, label: string, labelSize: number): Box {
  return withLabel(box, label.length * labelSize * 0.56)
}
