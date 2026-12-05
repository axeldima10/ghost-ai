import type { Connection } from "@xyflow/react"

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
