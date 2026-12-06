import {
  ARROW_HEADS,
  EDGE_FLOWS,
  EDGE_ROUTINGS,
  EDGE_STROKES,
  MAX_EDGE_NOTE_LENGTH,
  MAX_EDGE_PROTOCOL_LENGTH,
  type ArrowHead,
  type CanvasEdgeData,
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
  return {
    ...(flow !== undefined && { flow }),
    ...(protocolText && { protocol: protocolText }),
    ...(routing !== undefined && { routing }),
    ...(stroke !== undefined && { stroke }),
    ...(heads !== undefined && { arrowheads: heads }),
    ...(noteText && { note: noteText }),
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
  }
}
