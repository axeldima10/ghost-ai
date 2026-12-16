import {
  ARROW_HEADS,
  CANVAS_FONTS,
  EDGE_SIDES,
  EDGE_FLOWS,
  EDGE_ROUTINGS,
  EDGE_STROKES,
  MAX_EDGE_NOTE_LENGTH,
  MAX_EDGE_PROTOCOL_LENGTH,
  type ArrowHead,
  type CanvasEdgeData,
  type CanvasFont,
  type EdgeAnchor,
  type EdgeBend,
  type EdgeLabelPosition,
  type EdgeArrowheads,
  type EdgeFlow,
  type EdgeRouting,
  type EdgeStroke,
} from "@/types/canvas"

/**
 * The optional semantic and drawing fields of an edge (since 38): how the
 * components talk, the protocol, a note, and the path, stroke and heads.
 * Edges without them render as before spec 38.
 */
export type EdgeDetails = Omit<CanvasEdgeData, "label">

function isOneOf<T extends string>(allowed: readonly T[], value: unknown): value is T {
  return allowed.some((entry) => entry === value)
}

export function isEdgeFlow(value: unknown): value is EdgeFlow {
  return isOneOf(EDGE_FLOWS, value)
}

export function isEdgeRouting(value: unknown): value is EdgeRouting {
  return isOneOf(EDGE_ROUTINGS, value)
}

export function isEdgeStroke(value: unknown): value is EdgeStroke {
  return isOneOf(EDGE_STROKES, value)
}

export function isArrowHead(value: unknown): value is ArrowHead {
  return isOneOf(ARROW_HEADS, value)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/** Collapses whitespace and trims; the text stored for `protocol` / `note`. */
function cleanText(value: string): string {
  return value.replace(/\s+/g, " ").trim()
}

function parseArrowheads(value: unknown): EdgeArrowheads | null {
  if (!isRecord(value)) return null
  const { start, end } = value
  if (!isArrowHead(start) || !isArrowHead(end)) return null
  return { start, end }
}

/**
 * Validates stored details strictly: known flow, routing, stroke and heads,
 * and texts within their limits. Absent and empty fields are left out. Null
 * when a field is invalid.
 */
/** Largest coordinate a bend or label offset may hold, in canvas units. */
const MAX_OFFSET = 100_000

function isFiniteWithin(value: unknown, limit: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= limit
}

export function isCanvasFont(value: unknown): value is CanvasFont {
  return isOneOf(CANVAS_FONTS, value)
}

/** A fixed end (spec 50): a known side and a position in [0, 1]; null otherwise. */
export function parseEdgeAnchor(value: unknown): EdgeAnchor | null {
  if (!isRecord(value)) return null
  const { side, at } = value
  if (!isOneOf(EDGE_SIDES, side) || typeof at !== "number" || !(at >= 0 && at <= 1)) return null
  return { side, at }
}

/** A shaped path (spec 50); null when malformed. */
export function parseEdgeBend(value: unknown): EdgeBend | null {
  if (!isRecord(value)) return null
  if (value.axis === "x" || value.axis === "y") {
    return isFiniteWithin(value.value, MAX_OFFSET) ? { axis: value.axis, value: value.value } : null
  }
  if (value.axis === "xy") {
    return isFiniteWithin(value.x, MAX_OFFSET) && isFiniteWithin(value.y, MAX_OFFSET)
      ? { axis: "xy", x: value.x, y: value.y }
      : null
  }
  return null
}

/** A placed label (spec 50); null when malformed. */
export function parseEdgeLabelPosition(value: unknown): EdgeLabelPosition | null {
  if (!isRecord(value) || !isRecord(value.offset)) return null
  const { at } = value
  const { x, y } = value.offset
  if (typeof at !== "number" || !(at >= 0 && at <= 1)) return null
  if (!isFiniteWithin(x, MAX_OFFSET) || !isFiniteWithin(y, MAX_OFFSET)) return null
  return { at, offset: { x, y } }
}

/** The spec 50 fields, validated; null when one is invalid. */
function parseLayoutFields(data: Record<string, unknown>): Partial<EdgeDetails> | null {
  const { sourceAnchor, targetAnchor, bend, labelPosition, font } = data
  const fromAnchor = sourceAnchor === undefined ? undefined : parseEdgeAnchor(sourceAnchor)
  const toAnchor = targetAnchor === undefined ? undefined : parseEdgeAnchor(targetAnchor)
  const shaped = bend === undefined ? undefined : parseEdgeBend(bend)
  const placed = labelPosition === undefined ? undefined : parseEdgeLabelPosition(labelPosition)
  if (fromAnchor === null || toAnchor === null || shaped === null || placed === null) return null
  if (font !== undefined && !isCanvasFont(font)) return null
  return {
    ...(fromAnchor && { sourceAnchor: fromAnchor }),
    ...(toAnchor && { targetAnchor: toAnchor }),
    ...(shaped && { bend: shaped }),
    ...(placed && { labelPosition: placed }),
    ...(font !== undefined && { font }),
  }
}

export function parseEdgeDetails(data: Record<string, unknown>): EdgeDetails | null {
  const { flow, protocol, routing, stroke, arrowheads, note } = data
  if (flow !== undefined && !isEdgeFlow(flow)) return null
  if (routing !== undefined && !isEdgeRouting(routing)) return null
  if (stroke !== undefined && !isEdgeStroke(stroke)) return null
  if (protocol !== undefined && typeof protocol !== "string") return null
  if (note !== undefined && typeof note !== "string") return null
  const heads = arrowheads === undefined ? undefined : parseArrowheads(arrowheads)
  if (heads === null) return null
  const protocolText = protocol === undefined ? "" : cleanText(protocol)
  const noteText = note === undefined ? "" : cleanText(note)
  if (protocolText.length > MAX_EDGE_PROTOCOL_LENGTH) return null
  if (noteText.length > MAX_EDGE_NOTE_LENGTH) return null
  const layout = parseLayoutFields(data)
  if (layout === null) return null
  return {
    ...(flow !== undefined && { flow }),
    ...(protocolText && { protocol: protocolText }),
    ...(routing !== undefined && { routing }),
    ...(stroke !== undefined && { stroke }),
    ...(heads !== undefined && { arrowheads: heads }),
    ...(noteText && { note: noteText }),
    ...layout,
  }
}

/**
 * The details of a live edge as they are saved: unknown values are dropped
 * and texts are cut to their limits, so what is written always parses back.
 * Fields are written only when set, so plain edges save exactly as before.
 */
export function edgeDetailsOf(data: EdgeDetails | undefined): EdgeDetails {
  if (!data) return {}
  const protocol = typeof data.protocol === "string" ? cleanText(data.protocol) : ""
  const note = typeof data.note === "string" ? cleanText(data.note) : ""
  const heads = data.arrowheads === undefined ? null : parseArrowheads(data.arrowheads)
  return {
    ...(isEdgeFlow(data.flow) && { flow: data.flow }),
    ...(protocol && {
      protocol: protocol.slice(0, MAX_EDGE_PROTOCOL_LENGTH).trim(),
    }),
    ...(isEdgeRouting(data.routing) && { routing: data.routing }),
    ...(isEdgeStroke(data.stroke) && { stroke: data.stroke }),
    ...(heads && { arrowheads: heads }),
    ...(note && { note: note.slice(0, MAX_EDGE_NOTE_LENGTH).trim() }),
    ...(parseLayoutFields({
      sourceAnchor: data.sourceAnchor === undefined ? undefined : parseEdgeAnchor(data.sourceAnchor) ?? undefined,
      targetAnchor: data.targetAnchor === undefined ? undefined : parseEdgeAnchor(data.targetAnchor) ?? undefined,
      bend: data.bend === undefined ? undefined : parseEdgeBend(data.bend) ?? undefined,
      labelPosition:
        data.labelPosition === undefined ? undefined : parseEdgeLabelPosition(data.labelPosition) ?? undefined,
      font: isCanvasFont(data.font) ? data.font : undefined,
    }) ?? {}),
  }
}
