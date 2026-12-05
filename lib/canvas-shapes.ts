import {
  CANVAS_NODE_TYPE,
  DEFAULT_NODE_COLOR,
  NODE_SHAPES,
  type CanvasNode,
  type NodeShape,
} from "@/types/canvas"

/** Data-transfer type of a shape dragged from the shape panel. */
export const SHAPE_DRAG_MIME = "application/x-ghost-shape"

export interface ShapeSize {
  width: number
  height: number
}

/** What the shape panel puts in the drag payload. */
export interface ShapeDragPayload extends ShapeSize {
  shape: NodeShape
}

/**
 * Default size of a new node per shape: rectangles wider than tall, circles
 * square, diamonds larger so a label fits inside the inscribed area.
 */
export const DEFAULT_SHAPE_SIZES: Record<NodeShape, ShapeSize> = {
  rectangle: { width: 160, height: 80 },
  diamond: { width: 140, height: 140 },
  circle: { width: 100, height: 100 },
  pill: { width: 160, height: 60 },
  cylinder: { width: 120, height: 100 },
  hexagon: { width: 150, height: 90 },
}

/** Smallest size a node can be resized to, whatever its shape. */
export const MIN_NODE_SIZE: ShapeSize = { width: 60, height: 40 }

export function createShapeDragPayload(shape: NodeShape): ShapeDragPayload {
  return { shape, ...DEFAULT_SHAPE_SIZES[shape] }
}

function isNodeShape(value: unknown): value is NodeShape {
  return (
    typeof value === "string" &&
    (NODE_SHAPES as readonly string[]).includes(value)
  )
}

function isPositiveSize(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0
}

/** Parses a drag payload; `null` when it is not a valid shape payload. */
export function parseShapeDragPayload(raw: string): ShapeDragPayload | null {
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof value !== "object" || value === null) return null

  const { shape, width, height } = value as Record<string, unknown>
  if (!isNodeShape(shape) || !isPositiveSize(width) || !isPositiveSize(height)) {
    return null
  }
  return { shape, width, height }
}

let nodeIdCounter = 0

/** Node ID from the shape name, the current timestamp and a counter. */
export function createNodeId(shape: NodeShape): string {
  nodeIdCounter += 1
  return `${shape}-${Date.now()}-${nodeIdCounter}`
}

/** A new canvas node for a dropped shape, centered on `center` (canvas coordinates). */
export function createShapeNode(
  { shape, width, height }: ShapeDragPayload,
  center: { x: number; y: number },
): CanvasNode {
  return {
    id: createNodeId(shape),
    type: CANVAS_NODE_TYPE,
    position: { x: center.x - width / 2, y: center.y - height / 2 },
    width,
    height,
    data: { label: "", color: DEFAULT_NODE_COLOR, shape },
  }
}
