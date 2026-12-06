import {
  DEFAULT_EDGE_ROUTING,
  type CanvasEdgeData,
  type EdgeArrowheads,
  type EdgeFlow,
  type EdgeRouting,
  type EdgeStroke,
} from "@/types/canvas"

/**
 * The visual grammar of connections (spec 38, `ui-context.md` Edge Style):
 * what an edge looks like from its flow, unless it sets its own stroke or
 * arrowheads.
 *
 * - sync: solid
 * - async: dashed
 * - stream: dashed, with a slow flowing animation
 * - replication: dotted, double-headed
 * - dependency: dotted, no animation
 *
 * Edges with no flow are solid with an arrow at the target, as before.
 */

const FLOW_STROKES: Record<EdgeFlow, EdgeStroke> = {
  sync: "solid",
  async: "dashed",
  stream: "dashed",
  replication: "dotted",
  dependency: "dotted",
}

/** Heads when nothing says otherwise: an arrow at the target. */
export const DEFAULT_ARROWHEADS: EdgeArrowheads = { start: "none", end: "arrow" }

const DOUBLE_ARROWHEADS: EdgeArrowheads = { start: "arrow", end: "arrow" }

/** SVG `stroke-dasharray` per stroke (with round caps, `1 4` reads as dots). */
export const STROKE_DASHARRAY: Record<EdgeStroke, string | undefined> = {
  solid: undefined,
  dashed: "6 5",
  dotted: "1 4",
}

type StyleFields = Pick<CanvasEdgeData, "flow" | "routing" | "stroke" | "arrowheads">

export function edgeRoutingOf(data: StyleFields | undefined): EdgeRouting {
  return data?.routing ?? DEFAULT_EDGE_ROUTING
}

export function edgeStrokeOf(data: StyleFields | undefined): EdgeStroke {
  if (data?.stroke) return data.stroke
  return data?.flow ? FLOW_STROKES[data.flow] : "solid"
}

export function edgeArrowheadsOf(data: StyleFields | undefined): EdgeArrowheads {
  if (data?.arrowheads) return data.arrowheads
  return data?.flow === "replication" ? DOUBLE_ARROWHEADS : DEFAULT_ARROWHEADS
}

/**
 * Whether the edge shows the flowing animation: streams drawn with a broken
 * line (an explicit solid stroke has nothing to animate).
 */
export function isEdgeAnimated(data: StyleFields | undefined): boolean {
  return data?.flow === "stream" && edgeStrokeOf(data) !== "solid"
}

/** Above this many edges on the canvas, flow animations are paused. */
export const MAX_ANIMATED_EDGE_COUNT = 150
