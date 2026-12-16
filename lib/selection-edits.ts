import { createEdgeId } from "@/lib/canvas-edges"
import { isComponentNode, isZoneNode, nodeIdPrefix } from "@/lib/canvas-nodes"
import { createNodeId, DEFAULT_SHAPE_SIZES, ICON_NODE_SIZE } from "@/lib/canvas-shapes"
import { parentsFirst } from "@/lib/canvas-zones"
import { storedEdgeProtocol, edgeProtocolOf } from "@/lib/edge-protocols"
import { isNodeLocked } from "@/lib/node-appearance"
import { isComponentKind } from "@/lib/node-details"
import { nodeColorOf } from "@/lib/node-colors"
import { componentKindOf } from "@/lib/system-components"
import { findTechnology, technologyOf } from "@/lib/technologies"
import {
  DEFAULT_NODE_TEXT_SIZE,
  MAX_EDGE_NOTE_LENGTH,
  MAX_EDGE_PROTOCOL_LENGTH,
  MAX_NODE_DESCRIPTION_LENGTH,
  MAX_NODE_TECH_LENGTH,
  type CanvasEdge,
  type CanvasEdgeData,
  type CanvasNode,
  type CanvasNodeData,
  type ComponentKind,
  type ComponentNode,
  type NodeDisplay,
  type NodeTextSize,
} from "@/types/canvas"

/**
 * What the properties panel (spec 39) does to the selection, as pure
 * functions over node and edge data: the panel applies them through React
 * Flow's `updateNodeData` / `updateEdgeData` (synced by Liveblocks), and
 * `npm run canvas:check` tests them. A field set back to its default is
 * removed rather than stored, so data stays as small as before.
 */

/** The value every item shares, or `undefined` when they differ (or none). */
export function sharedValue<T, V>(items: readonly T[], read: (item: T) => V): V | undefined {
  if (items.length === 0) return undefined
  const first = read(items[0])
  return items.every((item) => read(item) === first) ? first : undefined
}

/** Collapses whitespace and trims, like the stored node and edge texts. */
function cleanText(text: string, max: number): string {
  return text.replace(/\s+/g, " ").trim().slice(0, max).trim()
}

/** Copies `data` without the given keys (absent keys are deleted on sync). */
function omit<T extends object, K extends keyof T>(data: T, ...keys: K[]): Omit<T, K> {
  const copy = { ...data }
  for (const key of keys) delete copy[key]
  return copy
}

// ---------------------------------------------------------------------------
// Nodes

/**
 * Sets what the component is, or makes it a plain shape (`null`, which also
 * drops the icon display). The node
 * takes the kind's shape, and its color when it still had the previous
 * kind's default color (or was a plain neutral shape); its size and label
 * stay. A catalog technology of another kind is dropped (free text stays).
 */
export function withNodeKind(data: CanvasNodeData, kind: ComponentKind | null): CanvasNodeData {
  // A plain shape cannot be shown as an icon.
  if (kind === null) return omit(data, "kind", "display")
  if (data.kind === kind) return data
  const next = componentKindOf(kind)
  const previousColor = data.kind ? componentKindOf(data.kind).color : "neutral"
  const keepsColor = nodeColorOf(data.color) !== previousColor
  const tech = technologyOf(data.tech)
  const dropsTech = tech !== undefined && tech.kind !== kind
  return {
    ...omit(data, ...(dropsTech ? (["tech"] as const) : [])),
    kind,
    shape: next.shape,
    color: keepsColor ? data.color : next.color,
  }
}

/**
 * Sets the technology from what the user picked or typed: a catalog
 * technology is stored by ID (and gives a plain node its kind), anything
 * else as free text (cut to `MAX_NODE_TECH_LENGTH`); empty text clears it.
 */
export function withNodeTech(data: CanvasNodeData, text: string): CanvasNodeData {
  const clean = cleanText(text, MAX_NODE_TECH_LENGTH)
  if (!clean) return omit(data, "tech")
  const tech = technologyOf(clean) ?? findTechnology(clean)
  if (!tech) return { ...data, tech: clean }
  const withKind = data.kind ? data : withNodeKind(data, tech.kind)
  return { ...withKind, tech: tech.id }
}

/** Sets the one-line description; empty text clears it. */
export function withNodeDescription(data: CanvasNodeData, text: string): CanvasNodeData {
  const clean = cleanText(text, MAX_NODE_DESCRIPTION_LENGTH)
  return clean ? { ...data, description: clean } : omit(data, "description")
}

/** Sets the label size; medium is the default and is not stored. */
export function withNodeTextSize(data: CanvasNodeData, size: NodeTextSize): CanvasNodeData {
  return size === DEFAULT_NODE_TEXT_SIZE ? omit(data, "textSize") : { ...data, textSize: size }
}

/**
 * Shows a component as its shape (the default, not stored) or as an icon.
 * Only nodes with a kind can be shown as an icon: others stay as they are.
 */
export function withNodeDisplay(data: CanvasNodeData, display: NodeDisplay): CanvasNodeData {
  if (display === "shape") return omit(data, "display")
  return isComponentKind(data.kind) ? { ...data, display } : data
}

/**
 * Where a node goes when its display changes, keeping its center: the icon
 * size, or back to its kind's size (or its shape's default size when it no
 * longer has its kind's shape).
 */
export function displayBox(
  node: Pick<ComponentNode, "position" | "width" | "height" | "measured" | "data">,
  display: NodeDisplay,
): Pick<ComponentNode, "position" | "width" | "height"> {
  const { kind, shape } = node.data
  const kindDefinition = isComponentKind(kind) ? componentKindOf(kind) : null
  const size =
    display === "icon"
      ? ICON_NODE_SIZE
      : kindDefinition && kindDefinition.shape === shape
        ? kindDefinition.size
        : DEFAULT_SHAPE_SIZES[shape]
  const width = node.width ?? node.measured?.width ?? size.width
  const height = node.height ?? node.measured?.height ?? size.height
  return {
    position: {
      x: node.position.x + (width - size.width) / 2,
      y: node.position.y + (height - size.height) / 2,
    },
    width: size.width,
    height: size.height,
  }
}

/** Locks or unlocks; unlocked is the default and is not stored. */
export function withNodeLocked(data: CanvasNodeData, locked: boolean): CanvasNodeData {
  return locked ? { ...data, locked: true } : omit(data, "locked")
}

/** The node's layer (React Flow `zIndex`); 0 when unset. */
export function layerOf(node: Pick<CanvasNode, "zIndex">): number {
  return node.zIndex ?? 0
}

/**
 * New layers that bring the chosen nodes above (`front`) or below (`back`)
 * every other node, keeping their order among themselves. Zones are always
 * drawn below the other nodes (spec 40), so zones are restacked among zones
 * and other nodes among other nodes.
 */
export function restackLayers(
  all: readonly CanvasNode[],
  chosenIds: ReadonlySet<string>,
  direction: "front" | "back",
): Map<string, number> {
  const layers = new Map<string, number>()
  for (const zones of [true, false]) {
    const peers = all.filter((node) => isZoneNode(node) === zones)
    for (const [id, layer] of restackPeers(peers, chosenIds, direction)) layers.set(id, layer)
  }
  return layers
}

function restackPeers(
  all: readonly CanvasNode[],
  chosenIds: ReadonlySet<string>,
  direction: "front" | "back",
): Map<string, number> {
  const chosen = all
    .filter((node) => chosenIds.has(node.id))
    .sort((a, b) => layerOf(a) - layerOf(b))
  const others = all.filter((node) => !chosenIds.has(node.id)).map(layerOf)
  const layers = new Map<string, number>()
  if (direction === "front") {
    const top = Math.max(0, ...others)
    chosen.forEach((node, index) => layers.set(node.id, top + 1 + index))
  } else {
    const bottom = Math.min(0, ...others)
    chosen.forEach((node, index) => layers.set(node.id, bottom - chosen.length + index))
  }
  return layers
}

/** How far a duplicate is moved from its original, in canvas pixels. */
export const DUPLICATE_OFFSET = 20

/**
 * Copies of the given nodes, moved by `DUPLICATE_OFFSET` and unlocked, with
 * copies of the connections running between two of them. Copies get fresh
 * IDs and are selected; the caller deselects the originals. A copy stays in
 * its original's zone (spec 40), or goes in the copy of that zone when the
 * zone is copied too (then it keeps its place in it); zones come first.
 */
export function duplicateItems(
  nodes: readonly CanvasNode[],
  edges: readonly CanvasEdge[],
): { nodes: CanvasNode[]; edges: CanvasEdge[] } {
  const newIds = new Map(nodes.map((node) => [node.id, createNodeId(nodeIdPrefix(node))]))
  const copyOf = <T extends CanvasNode>(node: T): T => {
    const copiedParent = node.parentId ? newIds.get(node.parentId) : undefined
    const offset = copiedParent ? 0 : DUPLICATE_OFFSET
    const copy = {
      ...node,
      id: newIds.get(node.id) as string,
      position: { x: node.position.x + offset, y: node.position.y + offset },
      data: isComponentNode(node) ? withNodeLocked({ ...node.data }, false) : { ...node.data },
      selected: true,
      ...((copiedParent ?? node.parentId) && { parentId: copiedParent ?? node.parentId }),
    }
    delete copy.measured
    delete copy.dragging
    delete copy.resizing
    return copy
  }
  const copies = parentsFirst(nodes.map(copyOf))
  const edgeCopies = edges.flatMap((edge): CanvasEdge[] => {
    const source = newIds.get(edge.source)
    const target = newIds.get(edge.target)
    if (!source || !target) return []
    return [
      {
        id: createEdgeId(),
        type: edge.type,
        source,
        target,
        sourceHandle: edge.sourceHandle ?? null,
        targetHandle: edge.targetHandle ?? null,
        data: structuredClone(edge.data ?? { label: "" }),
        selected: true,
      },
    ]
  })
  return { nodes: copies, edges: edgeCopies }
}

/** The nodes the panel may change: locked ones stay as they are. */
export function editableNodes<T extends CanvasNode>(nodes: readonly T[]): T[] {
  return nodes.filter((node) => !isNodeLocked(node.data))
}

// ---------------------------------------------------------------------------
// Edges

/** Edge data, with the empty action label of edges saved before labels. */
export function edgeDataOf(edge: Pick<CanvasEdge, "data">): CanvasEdgeData {
  return edge.data ?? { label: "" }
}

/**
 * Sets the protocol from a preset or typed text (stored as the preset ID
 * when it names one, else as text cut to `MAX_EDGE_PROTOCOL_LENGTH`); empty
 * text clears it. A preset's usual flow is applied when the edge has none.
 */
export function withEdgeProtocol(data: CanvasEdgeData, text: string): CanvasEdgeData {
  const clean = cleanText(text, MAX_EDGE_PROTOCOL_LENGTH)
  if (!clean) return omit(data, "protocol")
  const protocol = storedEdgeProtocol(clean)
  const defaultFlow = edgeProtocolOf(protocol)?.defaultFlow
  return {
    ...data,
    protocol,
    ...(!data.flow && defaultFlow && { flow: defaultFlow }),
  }
}

/** Sets the action label (empty when cleared, as labels always exist). */
export function withEdgeLabel(data: CanvasEdgeData, text: string): CanvasEdgeData {
  return { ...data, label: text.trim() }
}

/** Sets the note; empty text clears it. */
export function withEdgeNote(data: CanvasEdgeData, text: string): CanvasEdgeData {
  const clean = cleanText(text, MAX_EDGE_NOTE_LENGTH)
  return clean ? { ...data, note: clean } : omit(data, "note")
}

/**
 * The data of a reversed edge (spec 50): fixed ends swap, and a placed label
 * stays where it is on the path (`at` counted from the other end).
 */
export function reversedEdgeData(data: CanvasEdgeData): CanvasEdgeData {
  const next = { ...data }
  delete next.sourceAnchor
  delete next.targetAnchor
  return {
    ...next,
    ...(data.targetAnchor && { sourceAnchor: data.targetAnchor }),
    ...(data.sourceAnchor && { targetAnchor: data.sourceAnchor }),
    ...(data.labelPosition && {
      labelPosition: { ...data.labelPosition, at: Math.round((1 - data.labelPosition.at) * 1000) / 1000 },
    }),
  }
}

/**
 * The edge running the other way: source and target (and their handles)
 * swapped. Arrowheads stay at the same ends of the data (start, end), so an
 * arrow at the target now points at the former source.
 */
export function reversedEdge(
  edge: Pick<CanvasEdge, "source" | "target" | "sourceHandle" | "targetHandle">,
): Pick<CanvasEdge, "source" | "target" | "sourceHandle" | "targetHandle"> {
  return {
    source: edge.target,
    target: edge.source,
    sourceHandle: edge.targetHandle ?? null,
    targetHandle: edge.sourceHandle ?? null,
  }
}
