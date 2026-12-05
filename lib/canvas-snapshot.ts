import {
  CANVAS_EDGE_TYPE,
  CANVAS_NODE_TYPE,
  NODE_COLORS,
  NODE_SHAPES,
  type CanvasEdge,
  type CanvasNode,
  type CanvasSnapshot,
  type NodeColor,
  type NodeShape,
} from "@/types/canvas"

/** Most nodes or edges a saved canvas may hold. */
export const MAX_SNAPSHOT_ITEMS = 5000

type JsonRecord = Record<string, unknown>

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value)
}

function optionalSize(value: unknown): number | undefined | null {
  if (value === undefined) return undefined
  return isFiniteNumber(value) && value > 0 ? value : null
}

function isNodeColor(value: unknown): value is NodeColor {
  return NODE_COLORS.some((color) => color.fill === value)
}

function isNodeShape(value: unknown): value is NodeShape {
  return NODE_SHAPES.some((shape) => shape === value)
}

/** Copies only the fields the canvas persists; null when `value` is invalid. */
function parseNode(value: unknown): CanvasNode | null {
  if (!isRecord(value)) return null
  const { id, type, position, data, width, height } = value
  if (typeof id !== "string" || id === "" || type !== CANVAS_NODE_TYPE) {
    return null
  }
  if (!isRecord(position) || !isFiniteNumber(position.x) || !isFiniteNumber(position.y)) {
    return null
  }
  if (
    !isRecord(data) ||
    typeof data.label !== "string" ||
    !isNodeColor(data.color) ||
    !isNodeShape(data.shape)
  ) {
    return null
  }
  const nodeWidth = optionalSize(width)
  const nodeHeight = optionalSize(height)
  if (nodeWidth === null || nodeHeight === null) return null

  return {
    id,
    type: CANVAS_NODE_TYPE,
    position: { x: position.x, y: position.y },
    ...(nodeWidth !== undefined && { width: nodeWidth }),
    ...(nodeHeight !== undefined && { height: nodeHeight }),
    data: { label: data.label, color: data.color, shape: data.shape },
  }
}

function optionalHandle(value: unknown): string | null | undefined {
  if (value === undefined || value === null) return null
  return typeof value === "string" ? value : undefined
}

/** Copies only the fields the canvas persists; null when `value` is invalid. */
function parseEdge(value: unknown): CanvasEdge | null {
  if (!isRecord(value)) return null
  const { id, type, source, target, sourceHandle, targetHandle, data } = value
  if (typeof id !== "string" || id === "" || type !== CANVAS_EDGE_TYPE) {
    return null
  }
  if (typeof source !== "string" || typeof target !== "string") return null
  const fromHandle = optionalHandle(sourceHandle)
  const toHandle = optionalHandle(targetHandle)
  if (fromHandle === undefined || toHandle === undefined) return null
  // Edges created before labels existed have no `data`.
  if (data !== undefined && (!isRecord(data) || typeof data.label !== "string")) {
    return null
  }

  return {
    id,
    type: CANVAS_EDGE_TYPE,
    source,
    target,
    sourceHandle: fromHandle,
    targetHandle: toHandle,
    data: { label: isRecord(data) ? (data.label as string) : "" },
  }
}

function parseItems<T>(
  value: unknown,
  parseItem: (item: unknown) => T | null,
): T[] | null {
  if (!Array.isArray(value) || value.length > MAX_SNAPSHOT_ITEMS) return null
  const items: T[] = []
  for (const item of value) {
    const parsed = parseItem(item)
    if (!parsed) return null
    items.push(parsed)
  }
  return items
}

/**
 * Validates unknown JSON as a canvas snapshot and returns a clean copy that
 * keeps only persisted fields (no selection, drag or measurement state).
 * Null when any node or edge is invalid.
 */
export function parseCanvasSnapshot(value: unknown): CanvasSnapshot | null {
  if (!isRecord(value)) return null
  const nodes = parseItems(value.nodes, parseNode)
  const edges = parseItems(value.edges, parseEdge)
  if (!nodes || !edges) return null
  return { nodes, edges }
}

/**
 * The persisted form of the live canvas. Transient React Flow state
 * (selection, dragging, measured size) is dropped, so it never triggers a save.
 */
export function toCanvasSnapshot(
  nodes: readonly CanvasNode[],
  edges: readonly CanvasEdge[],
): CanvasSnapshot {
  return {
    nodes: nodes.map(({ id, position, width, height, data }) => ({
      id,
      type: CANVAS_NODE_TYPE,
      position: { x: position.x, y: position.y },
      ...(width !== undefined && { width }),
      ...(height !== undefined && { height }),
      data: { label: data.label, color: data.color, shape: data.shape },
    })),
    edges: edges.map(
      ({ id, source, target, sourceHandle, targetHandle, data }) => ({
        id,
        type: CANVAS_EDGE_TYPE,
        source,
        target,
        sourceHandle: sourceHandle ?? null,
        targetHandle: targetHandle ?? null,
        data: { label: data?.label ?? "" },
      }),
    ),
  }
}
