import type { Edge, Node } from "@xyflow/react"

/**
 * Node color pairs: a dark fill and a vivid text color readable on it.
 * The first entry is the default.
 */
export const NODE_COLORS = [
  { name: "neutral", fill: "#1F1F1F", text: "#EDEDED" },
  { name: "blue", fill: "#10233D", text: "#52A8FF" },
  { name: "purple", fill: "#2E1938", text: "#BF7AF0" },
  { name: "orange", fill: "#331B00", text: "#FF990A" },
  { name: "red", fill: "#3C1618", text: "#FF6166" },
  { name: "pink", fill: "#3A1726", text: "#F75F8F" },
  { name: "green", fill: "#0F2E18", text: "#62C073" },
  { name: "teal", fill: "#062822", text: "#0AC7B4" },
] as const

/** A node color, stored as the fill of one of the `NODE_COLORS` pairs. */
export type NodeColor = (typeof NODE_COLORS)[number]["fill"]

export const DEFAULT_NODE_COLOR: NodeColor = NODE_COLORS[0].fill

/** Supported node shapes. The first entry is the default. */
export const NODE_SHAPES = [
  "rectangle",
  "diamond",
  "circle",
  "pill",
  "cylinder",
  "hexagon",
] as const

export type NodeShape = (typeof NODE_SHAPES)[number]

export const DEFAULT_NODE_SHAPE: NodeShape = NODE_SHAPES[0]

/** React Flow `type` of every node on the canvas. */
export const CANVAS_NODE_TYPE = "canvasNode"

/** React Flow `type` of every edge on the canvas. */
export const CANVAS_EDGE_TYPE = "canvasEdge"

/**
 * Data carried by a canvas node. A `type` alias, not an interface: it is
 * synced through Liveblocks Storage, which needs JSON-compatible types.
 */
export type CanvasNodeData = {
  label: string
  color: NodeColor
  shape: NodeShape
}

export type CanvasNode = Node<CanvasNodeData, typeof CANVAS_NODE_TYPE>

/**
 * Data carried by a canvas edge: its inline label ("" when unlabeled). A
 * `type` alias for Liveblocks Storage. Edges created before labels existed
 * have no `data`; treat that as an empty label.
 */
export type CanvasEdgeData = {
  label: string
}

export type CanvasEdge = Edge<CanvasEdgeData, typeof CANVAS_EDGE_TYPE>

/**
 * A saved copy of the canvas: what autosave writes to Vercel Blob and what
 * the editor loads back into an empty room.
 */
export interface CanvasSnapshot {
  nodes: CanvasNode[]
  edges: CanvasEdge[]
}
