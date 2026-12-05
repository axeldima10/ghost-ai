import type { Connection, Node } from "@xyflow/react"

import { CANVAS_EDGE_TYPE, type CanvasEdge } from "@/types/canvas"

let edgeCounter = 0

/** A unique edge ID: timestamp plus a per-session counter. */
export function createEdgeId(): string {
  edgeCounter += 1
  return `edge-${Date.now().toString(36)}-${edgeCounter}`
}

/** Builds a canvas edge (type `canvasEdge`) from a completed connection. */
export function createCanvasEdge(connection: Connection): CanvasEdge {
  return {
    id: createEdgeId(),
    type: CANVAS_EDGE_TYPE,
    source: connection.source,
    target: connection.target,
    sourceHandle: connection.sourceHandle ?? null,
    targetHandle: connection.targetHandle ?? null,
    data: { label: "" },
  }
}

/** A connection is valid when it joins two different nodes. */
export function isValidCanvasConnection(
  connection: Pick<Connection, "source" | "target">,
): boolean {
  return connection.source !== connection.target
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
