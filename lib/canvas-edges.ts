import type { Connection, Node } from "@xyflow/react"

import { newElementFont } from "@/lib/canvas-fonts"
import type { ConnectorStyle } from "@/lib/connector-defaults"
import {
  CANVAS_EDGE_TYPE,
  type CanvasEdge,
  type CanvasEdgeData,
  type ComponentKind,
  type EdgeAnchor,
} from "@/types/canvas"

let edgeCounter = 0

/** A unique edge ID: timestamp plus a per-session counter. */
export function createEdgeId(): string {
  edgeCounter += 1
  return `edge-${Date.now().toString(36)}-${edgeCounter}`
}

/** Kinds whose outgoing connections are asynchronous by default. */
const ASYNC_SOURCE_KINDS: readonly ComponentKind[] = [
  "message-queue",
  "event-stream",
  "pubsub-topic",
]

export interface NewEdgeOptions {
  /** The user's last used connector style, copied onto the edge. */
  style?: ConnectorStyle
  /** Kind of the node the connection starts from. */
  sourceKind?: ComponentKind
  /** Where the connection was dropped on the target's outline (spec 50). */
  targetAnchor?: EdgeAnchor
}

/**
 * The data of a new edge: an empty action label, the last used routing,
 * stroke and arrowheads, and `async` when it starts from a queue or stream.
 */
export function newEdgeData({ style, sourceKind, targetAnchor }: NewEdgeOptions = {}): CanvasEdgeData {
  return {
    label: "",
    ...(targetAnchor && { targetAnchor }),
    ...newElementFont(),
    ...(sourceKind && ASYNC_SOURCE_KINDS.includes(sourceKind) && { flow: "async" as const }),
    ...(style?.routing && { routing: style.routing }),
    ...(style?.stroke && { stroke: style.stroke }),
    ...(style?.arrowheads && { arrowheads: { ...style.arrowheads } }),
  }
}

/** Builds a canvas edge (type `canvasEdge`) from a completed connection. */
export function createCanvasEdge(
  connection: Connection,
  options?: NewEdgeOptions,
): CanvasEdge {
  return {
    id: createEdgeId(),
    type: CANVAS_EDGE_TYPE,
    source: connection.source,
    target: connection.target,
    sourceHandle: connection.sourceHandle ?? null,
    targetHandle: connection.targetHandle ?? null,
    data: newEdgeData(options),
  }
}

/** A connection is valid when it joins two different nodes. */
export function isValidCanvasConnection(
  connection: Pick<Connection, "source" | "target">,
): boolean {
  return connection.source !== connection.target
}

/**
 * The edge with one end moved to where the user dropped it (spec 39a): its
 * ends and handles come from the new connection; its ID, type and data (label,
 * flow, protocol, style, arrowheads, note) stay. Null when nothing changes or
 * the drop is refused (both ends on the same node).
 */
export function reconnectedEdge(edge: CanvasEdge, connection: Connection): CanvasEdge | null {
  if (!isValidCanvasConnection(connection)) return null
  const sourceHandle = connection.sourceHandle ?? null
  const targetHandle = connection.targetHandle ?? null
  const unchanged =
    connection.source === edge.source &&
    connection.target === edge.target &&
    sourceHandle === (edge.sourceHandle ?? null) &&
    targetHandle === (edge.targetHandle ?? null)
  if (unchanged) return null
  return {
    ...edge,
    source: connection.source,
    target: connection.target,
    sourceHandle,
    targetHandle,
  }
}

/** A node side, which is also the ID of the connection handle on it. */
export type HandleSide = "top" | "right" | "bottom" | "left"

/** The parts of a node needed to place edges between nodes. */
export type NodeBox = Pick<Node, "position" | "width" | "height">

function centerOf(box: NodeBox): { x: number; y: number } {
  return {
    x: box.position.x + (box.width ?? 0) / 2,
    y: box.position.y + (box.height ?? 0) / 2,
  }
}

/**
 * The sides of two nodes that face each other, so an edge leaves and enters
 * through the nearest handles: `[sourceHandle, targetHandle]`.
 */
export function facingSides(
  source: NodeBox,
  target: NodeBox,
): [HandleSide, HandleSide] {
  const from = centerOf(source)
  const to = centerOf(target)
  const dx = to.x - from.x
  const dy = to.y - from.y
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0 ? ["right", "left"] : ["left", "right"]
  }
  return dy >= 0 ? ["bottom", "top"] : ["top", "bottom"]
}
