import { isNoteTone, isZoneKind } from "@/lib/canvas-nodes"
import { normalizeHierarchy, readHierarchy } from "@/lib/canvas-zones"
import { edgeDetailsOf, isCanvasFont, parseEdgeDetails } from "@/lib/edge-details"
import { nodeColorOf, toNodeColorName } from "@/lib/node-colors"
import { nodeAppearanceOf, parseNodeAppearance } from "@/lib/node-appearance"
import { nodeDetailsOf, parseNodeDetails } from "@/lib/node-details"
import {
  CANVAS_EDGE_TYPE,
  CANVAS_NODE_TYPE,
  CANVAS_NOTE_TYPE,
  CANVAS_TEXT_TYPE,
  CANVAS_ZONE_TYPE,
  MAX_NOTE_TEXT_LENGTH,
  MAX_ZONE_LABEL_LENGTH,
  NODE_COLOR_NAMES,
  NODE_SHAPES,
  type CanvasEdge,
  type CanvasFont,
  type CanvasNode,
  type CanvasSnapshot,
  type ComponentNode,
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

/** A node layer (React Flow `zIndex`, since 39): a whole number. */
function isLayer(value: unknown): value is number {
  return Number.isSafeInteger(value)
}

function isNodeShape(value: unknown): value is NodeShape {
  return NODE_SHAPES.some((shape) => shape === value)
}

function isPaletteName(value: unknown): value is NodeColor {
  return NODE_COLOR_NAMES.some((color) => color === value)
}

/** A note's or free text's text: a string within `MAX_NOTE_TEXT_LENGTH`. */
function isNoteText(value: unknown): value is string {
  return typeof value === "string" && value.length <= MAX_NOTE_TEXT_LENGTH
}

/**
 * The fields every node type shares: ID, position, optional size, layer
 * (`zIndex`, since 39) and zone (`parentId`, since 40; checked against the
 * other nodes afterwards). Null when one is invalid.
 */
function parseNodeFrame(value: JsonRecord) {
  const { id, position, width, height, zIndex, parentId } = value
  if (typeof id !== "string" || id === "") return null
  if (!isRecord(position) || !isFiniteNumber(position.x) || !isFiniteNumber(position.y)) {
    return null
  }
  const nodeWidth = optionalSize(width)
  const nodeHeight = optionalSize(height)
  if (nodeWidth === null || nodeHeight === null) return null
  if (zIndex !== undefined && !isLayer(zIndex)) return null
  if (parentId !== undefined && (typeof parentId !== "string" || parentId === "")) return null
  return {
    id,
    position: { x: position.x, y: position.y },
    ...(nodeWidth !== undefined && { width: nodeWidth }),
    ...(nodeHeight !== undefined && { height: nodeHeight }),
    ...(isLayer(zIndex) && zIndex !== 0 && { zIndex }),
    ...(typeof parentId === "string" && { parentId }),
  }
}

/**
 * A component's data. Colors come out as palette names, legacy fill hexes
 * included. The optional `kind`, `tech` and `description` are kept when
 * present and valid, and so are `textSize`, `locked` and `display`.
 */
function parseComponentData(data: JsonRecord): ComponentNode["data"] | null {
  if (typeof data.label !== "string" || !isNodeShape(data.shape)) return null
  const color = toNodeColorName(data.color)
  if (!color) return null
  const details = parseNodeDetails(data)
  if (!details) return null
  const appearance = parseNodeAppearance(data)
  if (!appearance) return null
  return { label: data.label, color, shape: data.shape, ...details, ...appearance }
}

/**
 * Copies only the fields the canvas persists; null when `value` is invalid.
 * Components, zones (title within `MAX_ZONE_LABEL_LENGTH`, known kind,
 * palette name), notes (text within `MAX_NOTE_TEXT_LENGTH`, known tone) and
 * free text (text within the same limit).
 */
function parseNode(value: unknown): CanvasNode | null {
  if (!isRecord(value) || !isRecord(value.data)) return null
  const frame = parseNodeFrame(value)
  if (!frame) return null
  const data = value.data
  const font = parseFont(data)
  if (!font) return null
  switch (value.type) {
    case CANVAS_NODE_TYPE: {
      const parsed = parseComponentData(data)
      return parsed && { ...frame, type: CANVAS_NODE_TYPE, data: { ...parsed, ...font } }
    }
    case CANVAS_ZONE_TYPE: {
      const { label, zoneKind, color } = data
      if (typeof label !== "string" || label.length > MAX_ZONE_LABEL_LENGTH) return null
      if (!isZoneKind(zoneKind) || !isPaletteName(color)) return null
      return { ...frame, type: CANVAS_ZONE_TYPE, data: { label, zoneKind, color, ...font } }
    }
    case CANVAS_NOTE_TYPE: {
      const { text, tone } = data
      if (!isNoteText(text) || !isNoteTone(tone)) return null
      return { ...frame, type: CANVAS_NOTE_TYPE, data: { text, tone, ...font } }
    }
    case CANVAS_TEXT_TYPE: {
      if (!isNoteText(data.text)) return null
      return { ...frame, type: CANVAS_TEXT_TYPE, data: { text: data.text, ...font } }
    }
    default:
      return null
  }
}

/**
 * The `font` of a node (spec 50): `{}` when absent, `{ font }` when known,
 * null when invalid.
 */
function parseFont(data: JsonRecord): { font?: CanvasFont } | null {
  if (data.font === undefined) return {}
  return isCanvasFont(data.font) ? { font: data.font } : null
}

/** The `font` of a live node as saved: written only when known. */
function fontOf(data: { font?: unknown }): { font?: CanvasFont } {
  return isCanvasFont(data.font) ? { font: data.font } : {}
}

function optionalHandle(value: unknown): string | null | undefined {
  if (value === undefined || value === null) return null
  return typeof value === "string" ? value : undefined
}

/**
 * Copies only the fields the canvas persists; null when `value` is invalid.
 * The optional `flow`, `protocol`, `routing`, `stroke`, `arrowheads` and
 * `note` are kept when present and valid.
 */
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
  const details = isRecord(data) ? parseEdgeDetails(data) : {}
  if (!details) return null

  return {
    id,
    type: CANVAS_EDGE_TYPE,
    source,
    target,
    sourceHandle: fromHandle,
    targetHandle: toHandle,
    data: { label: isRecord(data) ? (data.label as string) : "", ...details },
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
 * keeps only persisted fields (no selection, drag or measurement state), with
 * node colors normalized to palette names and zones before what they hold.
 * Null when any node or edge is invalid, including a `parentId` naming a
 * missing node or one that is not a zone, a loop of parents, or zones
 * nested deeper than `MAX_ZONE_DEPTH` levels.
 */
export function parseCanvasSnapshot(value: unknown): CanvasSnapshot | null {
  if (!isRecord(value)) return null
  const nodes = parseItems(value.nodes, parseNode)
  const edges = parseItems(value.edges, parseEdge)
  if (!nodes || !edges) return null
  const { parents } = readHierarchy(nodes)
  if (nodes.some((node) => node.parentId !== undefined && parents.get(node.id) !== node.parentId)) {
    return null
  }
  return { nodes: normalizeHierarchy(nodes), edges }
}

/** The persisted fields of one live node (see `toCanvasSnapshot`). */
function snapshotNode(node: CanvasNode): CanvasNode {
  const { id, position, width, height, zIndex, parentId } = node
  const frame = {
    id,
    position: { x: position.x, y: position.y },
    ...(width !== undefined && { width }),
    ...(height !== undefined && { height }),
    ...(isLayer(zIndex) && zIndex !== 0 && { zIndex }),
    ...(parentId && { parentId }),
  }
  switch (node.type) {
    case CANVAS_ZONE_TYPE:
      return {
        ...frame,
        type: CANVAS_ZONE_TYPE,
        data: {
          label: node.data.label.slice(0, MAX_ZONE_LABEL_LENGTH),
          zoneKind: isZoneKind(node.data.zoneKind) ? node.data.zoneKind : "group",
          color: nodeColorOf(node.data.color),
          ...fontOf(node.data),
        },
      }
    case CANVAS_NOTE_TYPE:
      return {
        ...frame,
        type: CANVAS_NOTE_TYPE,
        data: {
          text: node.data.text.slice(0, MAX_NOTE_TEXT_LENGTH),
          tone: isNoteTone(node.data.tone) ? node.data.tone : "info",
          ...fontOf(node.data),
        },
      }
    case CANVAS_TEXT_TYPE:
      return {
        ...frame,
        type: CANVAS_TEXT_TYPE,
        data: { text: node.data.text.slice(0, MAX_NOTE_TEXT_LENGTH), ...fontOf(node.data) },
      }
    default:
      return {
        ...frame,
        type: CANVAS_NODE_TYPE,
        data: {
          label: node.data.label,
          color: nodeColorOf(node.data.color),
          shape: node.data.shape,
          ...nodeDetailsOf(node.data),
          ...nodeAppearanceOf(node.data),
          ...fontOf(node.data),
        },
      }
  }
}

/**
 * The persisted form of the live canvas. Transient React Flow state
 * (selection, dragging, measured size) is dropped, so it never triggers a save.
 * Colors are written as palette names, also for nodes that still hold a
 * legacy fill hex in the room. `kind`, `tech` and `description` are written
 * only when set, so plain shapes save exactly as before spec 37; the same
 * goes for the edge fields of spec 38 and for the text size, lock and layer
 * of spec 39 (a layer of 0 is the default and is not written). Zones, notes
 * and free text (spec 40) keep their `parentId`; a link the parser would
 * refuse (a concurrent delete can leave one in the room) is dropped with the
 * node kept where it is drawn, and zones come before their children, so what
 * is saved always loads.
 */
export function toCanvasSnapshot(
  nodes: readonly CanvasNode[],
  edges: readonly CanvasEdge[],
): CanvasSnapshot {
  return {
    nodes: normalizeHierarchy(nodes.map(snapshotNode)),
    edges: edges.map(
      ({ id, source, target, sourceHandle, targetHandle, data }) => ({
        id,
        type: CANVAS_EDGE_TYPE,
        source,
        target,
        sourceHandle: sourceHandle ?? null,
        targetHandle: targetHandle ?? null,
        data: { label: data?.label ?? "", ...edgeDetailsOf(data) },
      }),
    ),
  }
}
