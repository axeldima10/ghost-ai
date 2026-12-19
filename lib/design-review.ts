import type { NodeBox } from "@/lib/canvas-edges"
import { geometryEdgeOf, geometryNodeOf } from "@/lib/canvas-geometry"
import { layoutEdges, overlappingEdges } from "@/lib/edge-geometry"
import { isVagueLabel } from "@/lib/request-label"
import { findFreePosition, type Point } from "@/lib/canvas-layout"
import {
  DEFAULT_NOTE_WIDTH,
  estimateNoteHeight,
  isComponentNode,
  isNoteNode,
  isZoneNode,
} from "@/lib/canvas-nodes"
import type { ShapeSize } from "@/lib/canvas-shapes"
import {
  readHierarchy,
  sizeOf,
  ZONE_PADDING,
  ZONE_TITLE_SPACE,
} from "@/lib/canvas-zones"
import type { CanvasEdge, CanvasNode } from "@/types/canvas"

/**
 * The design agent's final pass (spec 41), checked with code rather than by
 * the model: no connection without a label or with a vague one, no item overlapping
 * another, no item outside its zone, no two connections drawn on top of each
 * other (spec 50). What can be fixed is fixed here
 * (overlapping items move to the nearest free spot, zones grow around what
 * they hold); what cannot is counted so the run's summary lists it. Only
 * what the run touched is checked: people's own content is left alone.
 */

/** What is still wrong after the fixes, by kind. */
export interface DesignIssues {
  /** Connections the run made or changed that have no action label. */
  unlabeledEdges: number
  /** Connections the run made or changed whose label is not a request (spec 51). */
  vagueLabels: number
  /** Items that still overlap another item. */
  overlaps: number
  /** Zones overlapping another zone, or covering an item that is not in them. */
  zoneConflicts: number
  /** Pairs of connections that run on top of each other (spec 50). */
  overlappingLines: number
}

export interface DesignReview {
  /** The nodes with the fixes applied (unchanged nodes keep their identity). */
  nodes: CanvasNode[]
  /** IDs of nodes whose position or size changed. */
  changed: string[]
  /** IDs of nodes that moved on screen (their connections need new sides). */
  moved: string[]
  fixed: { overlaps: number; zonesGrown: number }
  issues: DesignIssues
  /** One English line per remaining issue, for the logs. */
  details: string[]
}

/** What the run added or changed. */
export interface TouchedItems {
  nodes: ReadonlySet<string>
  edges: ReadonlySet<string>
}

/**
 * A node's size for layout: its stored size, or for a note (whose height
 * follows its text and is never stored) an estimate from its text.
 */
export function layoutSizeOf(node: CanvasNode): ShapeSize {
  if (isNoteNode(node)) {
    const width = node.width ?? DEFAULT_NOTE_WIDTH
    return { width, height: estimateNoteHeight(node.data.text, width) }
  }
  return sizeOf(node)
}

/** The nodes with every note's height filled in from `layoutSizeOf`. */
export function withLayoutSizes(nodes: readonly CanvasNode[]): CanvasNode[] {
  return nodes.map((node) => (isNoteNode(node) ? { ...node, ...layoutSizeOf(node) } : node))
}

/** Whether two boxes share some area (touching edges do not count). */
export function boxesOverlap(a: NodeBox, b: NodeBox): boolean {
  const aw = a.width ?? 0
  const ah = a.height ?? 0
  const bw = b.width ?? 0
  const bh = b.height ?? 0
  return (
    a.position.x < b.position.x + bw &&
    b.position.x < a.position.x + aw &&
    a.position.y < b.position.y + bh &&
    b.position.y < a.position.y + ah
  )
}

function contains(outer: NodeBox, inner: NodeBox): boolean {
  return (
    inner.position.x >= outer.position.x &&
    inner.position.y >= outer.position.y &&
    inner.position.x + (inner.width ?? 0) <= outer.position.x + (outer.width ?? 0) &&
    inner.position.y + (inner.height ?? 0) <= outer.position.y + (outer.height ?? 0)
  )
}

function nameOf(node: CanvasNode): string {
  if (isComponentNode(node) && node.data.label.trim()) return `"${node.data.label.trim()}"`
  if (isZoneNode(node) && node.data.label.trim()) return `zone "${node.data.label.trim()}"`
  return `"${node.id}"`
}

export function reviewDesign(
  nodes: readonly CanvasNode[],
  edges: readonly CanvasEdge[],
  touched: TouchedItems,
): DesignReview {
  const hierarchy = readHierarchy(nodes)
  const byId = hierarchy.byId
  const absolute = new Map<string, Point>(hierarchy.absolute)
  const sizes = new Map(nodes.map((node) => [node.id, layoutSizeOf(node)]))
  const boxOf = (id: string): NodeBox => ({
    position: absolute.get(id) ?? { x: 0, y: 0 },
    ...(sizes.get(id) ?? { width: 0, height: 0 }),
  })
  const isLocked = (node: CanvasNode) => isComponentNode(node) && node.data.locked === true
  const moved = new Set<string>()
  const details: string[] = []
  let fixedOverlaps = 0

  // 1. Overlapping items: move what the run touched to the nearest free spot.
  const solid = nodes.filter((node) => !isZoneNode(node))
  for (const node of solid) {
    if (!touched.nodes.has(node.id) || isLocked(node)) continue
    const others = solid.filter((other) => other.id !== node.id).map((other) => boxOf(other.id))
    if (!others.some((other) => boxesOverlap(boxOf(node.id), other))) continue
    const size = sizes.get(node.id) ?? { width: 0, height: 0 }
    const free = findFreePosition(boxOf(node.id).position, size, others)
    if (others.some((other) => boxesOverlap({ position: free, ...size }, other))) continue
    absolute.set(node.id, free)
    moved.add(node.id)
    fixedOverlaps += 1
  }

  // 2. Items outside their zone: grow the zone (innermost zones first, so
  // their parents grow around them). Growing keeps everything in place on
  // screen.
  const childrenOf = new Map<string, string[]>()
  for (const [child, parent] of hierarchy.parents) {
    childrenOf.set(parent, [...(childrenOf.get(parent) ?? []), child])
  }
  const involved = (id: string): boolean =>
    touched.nodes.has(id) ||
    moved.has(id) ||
    (childrenOf.get(id) ?? []).some(involved)
  const grown = new Set<string>()
  const zones = nodes
    .filter(isZoneNode)
    .sort((a, b) => (hierarchy.depths.get(b.id) ?? 0) - (hierarchy.depths.get(a.id) ?? 0))
  for (const zone of zones) {
    const children = childrenOf.get(zone.id) ?? []
    if (children.length === 0 || !involved(zone.id)) continue
    const boxes = children.map(boxOf)
    const minX = Math.min(...boxes.map((box) => box.position.x))
    const minY = Math.min(...boxes.map((box) => box.position.y))
    const maxX = Math.max(...boxes.map((box) => box.position.x + (box.width ?? 0)))
    const maxY = Math.max(...boxes.map((box) => box.position.y + (box.height ?? 0)))
    const current = boxOf(zone.id)
    // Children inside the zone (even flush with its edge) need no growth:
    // padding only applies once the zone has to grow anyway, so it never
    // pushes a zone into an item outside it.
    const held = { position: { x: minX, y: minY }, width: maxX - minX, height: maxY - minY }
    if (contains(current, held)) continue
    const left = minX - ZONE_PADDING
    const top = minY - ZONE_PADDING - ZONE_TITLE_SPACE
    const right = maxX + ZONE_PADDING
    const bottom = maxY + ZONE_PADDING
    const x = Math.min(current.position.x, left)
    const y = Math.min(current.position.y, top)
    absolute.set(zone.id, { x, y })
    sizes.set(zone.id, {
      width: Math.max(current.position.x + (current.width ?? 0), right) - x,
      height: Math.max(current.position.y + (current.height ?? 0), bottom) - y,
    })
    grown.add(zone.id)
  }

  // Stored positions are relative to the parent zone.
  const changed: string[] = []
  const fixedNodes = nodes.map((node) => {
    const own = absolute.get(node.id) ?? node.position
    const parentId = hierarchy.parents.get(node.id)
    const origin = parentId ? absolute.get(parentId) : undefined
    const position = origin ? { x: own.x - origin.x, y: own.y - origin.y } : own
    const resized = grown.has(node.id)
    if (position.x === node.position.x && position.y === node.position.y && !resized) return node
    changed.push(node.id)
    return {
      ...node,
      position,
      ...(resized && sizes.get(node.id)),
    } as CanvasNode
  })

  // 3. What is left: overlaps, zone conflicts and unlabeled connections.
  const isAncestor = (zoneId: string, id: string): boolean => {
    let parent = hierarchy.parents.get(id)
    while (parent) {
      if (parent === zoneId) return true
      parent = hierarchy.parents.get(parent)
    }
    return false
  }
  const recent = (id: string) => touched.nodes.has(id) || moved.has(id) || grown.has(id)

  let overlaps = 0
  for (let i = 0; i < solid.length; i++) {
    for (let j = i + 1; j < solid.length; j++) {
      const [a, b] = [solid[i], solid[j]]
      if (!recent(a.id) && !recent(b.id)) continue
      if (!boxesOverlap(boxOf(a.id), boxOf(b.id))) continue
      overlaps += 1
      details.push(`${nameOf(a)} overlaps ${nameOf(b)}`)
    }
  }

  let zoneConflicts = 0
  for (const zone of zones) {
    for (const other of nodes) {
      if (other.id === zone.id) continue
      if (isAncestor(zone.id, other.id) || isAncestor(other.id, zone.id)) continue
      if (!recent(zone.id) && !recent(other.id)) continue
      if (!boxesOverlap(boxOf(zone.id), boxOf(other.id))) continue
      // Each pair of zones once.
      if (isZoneNode(other) && other.id < zone.id) continue
      zoneConflicts += 1
      details.push(
        isZoneNode(other)
          ? `${nameOf(zone)} overlaps ${nameOf(other)}`
          : `${nameOf(other)} sits on ${nameOf(zone)} without being in it`,
      )
    }
  }

  let unlabeledEdges = 0
  let vagueLabels = 0
  for (const edge of edges) {
    if (!touched.edges.has(edge.id)) continue
    const label = edge.data?.label.trim() ?? ""
    const isVague = isVagueLabel(label, edge.data?.flow)
    if (label && !isVague) continue
    const from = byId.get(edge.source)
    const to = byId.get(edge.target)
    const ends = `${from ? nameOf(from) : `"${edge.source}"`} → ${to ? nameOf(to) : `"${edge.target}"`}`
    if (isVague) {
      vagueLabels += 1
      details.push(`the connection ${ends} has a vague label ("${label}")`)
    } else {
      unlabeledEdges += 1
      details.push(`the connection ${ends} has no label`)
    }
  }

  // Lines drawn as the canvas draws them, on the fixed positions.
  let overlappingLines = 0
  const layout = layoutEdges(
    nodes.map((node) => {
      const box = boxOf(node.id)
      return geometryNodeOf(node.id, node.type, node.data, {
        ...box.position,
        width: box.width ?? 0,
        height: box.height ?? 0,
      })
    }),
    edges.map(geometryEdgeOf),
  )
  const edgeById = new Map(edges.map((edge) => [edge.id, edge]))
  const endsOf = (id: string) => {
    const edge = edgeById.get(id)!
    const from = byId.get(edge.source)
    const to = byId.get(edge.target)
    return `${from ? nameOf(from) : `"${edge.source}"`} → ${to ? nameOf(to) : `"${edge.target}"`}`
  }
  for (const [one, two] of overlappingEdges(layout)) {
    if (!touched.edges.has(one) && !touched.edges.has(two)) continue
    overlappingLines += 1
    details.push(`the connections ${endsOf(one)} and ${endsOf(two)} are drawn on top of each other`)
  }

  return {
    nodes: fixedNodes,
    changed,
    moved: [...moved],
    fixed: { overlaps: fixedOverlaps, zonesGrown: grown.size },
    issues: { unlabeledEdges, vagueLabels, overlaps, zoneConflicts, overlappingLines },
    details,
  }
}

/** Whether a review left something unfixed. */
export function hasDesignIssues(issues: DesignIssues): boolean {
  return Object.values(issues).some((count) => count > 0)
}
