import type { Point } from "@/lib/canvas-layout"
import {
  createZoneNode,
  ESTIMATED_TEXT_HEIGHT,
  isNoteNode,
  isTextNode,
  isZoneNode,
} from "@/lib/canvas-nodes"
import type { ShapeSize } from "@/lib/canvas-shapes"
import { MAX_ZONE_DEPTH, type CanvasNode, type ZoneNode } from "@/types/canvas"

/**
 * Zones and their children (spec 40), as pure functions over nodes. A node
 * inside a zone has the zone's ID as React Flow `parentId` and a position
 * relative to the zone, so moving a zone moves what is inside. These helpers
 * keep the rules in one place: a parent must exist and be a zone, zones nest
 * at most `MAX_ZONE_DEPTH` levels, and parents come before their children in
 * the node list (React Flow needs them first; Liveblocks keeps no order).
 */

/** What the hierarchy needs to know about a node (stored or live). */
export interface HierarchyNode {
  id: string
  type?: string
  position: Point
  width?: number
  height?: number
  measured?: { width?: number; height?: number }
  parentId?: string
}

/** Space kept around the nodes of a new group. */
export const ZONE_PADDING = 40

/** Extra space above them for the zone's title tag. */
export const ZONE_TITLE_SPACE = 24

const isZone = (node: HierarchyNode) => isZoneNode(node as Pick<CanvasNode, "type">)

/** A node's size: stored, else measured, else an estimate. */
export function sizeOf(node: HierarchyNode): ShapeSize {
  const typed = node as Pick<CanvasNode, "type">
  const estimatedHeight = isNoteNode(typed) || isTextNode(typed) ? ESTIMATED_TEXT_HEIGHT : 0
  return {
    width: node.width ?? node.measured?.width ?? 0,
    height: node.height ?? node.measured?.height ?? estimatedHeight,
  }
}

/** The hierarchy of a node list, with only the parent links that are valid. */
export interface Hierarchy<T extends HierarchyNode> {
  byId: Map<string, T>
  /** Child ID → parent zone ID, for valid links only. */
  parents: Map<string, string>
  /** Number of zones above each node (0 at the top level). */
  depths: Map<string, number>
  /** Absolute (canvas) position of each node's top-left corner. */
  absolute: Map<string, Point>
}

/**
 * Reads the hierarchy. A link is dropped when the parent is missing, is not
 * a zone, is part of a cycle, or would put a zone deeper than
 * `MAX_ZONE_DEPTH` levels (a non-zone may sit in a zone of the last level).
 * A node whose link is dropped stays where it is drawn: its absolute
 * position counts its former parent's position when that one exists.
 */
export function readHierarchy<T extends HierarchyNode>(nodes: readonly T[]): Hierarchy<T> {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const parents = new Map<string, string>()
  const depths = new Map<string, number>()
  const absolute = new Map<string, Point>()
  const visiting = new Set<string>()

  function visit(node: T): void {
    if (depths.has(node.id)) return
    const parent = node.parentId ? byId.get(node.parentId) : undefined
    // No parent, or a cycle (the parent is waiting on this branch): the
    // node is a root.
    if (!parent || parent.id === node.id || visiting.has(parent.id)) {
      depths.set(node.id, 0)
      absolute.set(node.id, { ...node.position })
      return
    }
    visiting.add(node.id)
    visit(parent)
    visiting.delete(node.id)

    const parentAbsolute = absolute.get(parent.id) ?? parent.position
    const depth = (depths.get(parent.id) ?? 0) + 1
    // Its own level when it is a zone: a zone at depth 2 is the 3rd level.
    const level = depth + (isZone(node) ? 1 : 0)
    if (isZone(parent) && level <= MAX_ZONE_DEPTH) {
      parents.set(node.id, parent.id)
      depths.set(node.id, depth)
    } else {
      depths.set(node.id, 0)
    }
    absolute.set(node.id, {
      x: parentAbsolute.x + node.position.x,
      y: parentAbsolute.y + node.position.y,
    })
  }

  for (const node of nodes) visit(node)
  return { byId, parents, depths, absolute }
}

/**
 * The nodes as React Flow and the snapshot need them: every parent link
 * valid (an invalid one is removed and the node keeps its place on screen)
 * and parents before their children. Nodes that do not change keep their
 * identity.
 */
export function normalizeHierarchy<T extends HierarchyNode>(nodes: readonly T[]): T[] {
  const { parents, depths, absolute } = readHierarchy(nodes)
  const fixed = nodes.map((node) => {
    if (!node.parentId || parents.get(node.id) === node.parentId) return node
    const copy = { ...node, position: absolute.get(node.id) ?? node.position }
    delete copy.parentId
    return copy
  })
  // A stable sort by depth puts every parent before its children.
  return fixed
    .map((node, index) => ({ node, index, depth: depths.get(node.id) ?? 0 }))
    .sort((a, b) => a.depth - b.depth || a.index - b.index)
    .map(({ node }) => node)
}

/** The level of a zone: 1 at the top level, up to `MAX_ZONE_DEPTH`. */
function zoneLevel(hierarchy: Hierarchy<HierarchyNode>, zoneId: string): number {
  return (hierarchy.depths.get(zoneId) ?? 0) + 1
}

/** IDs of every node inside `id`, at any depth. */
export function descendantsOf(hierarchy: Hierarchy<HierarchyNode>, id: string): Set<string> {
  const children = new Map<string, string[]>()
  for (const [child, parent] of hierarchy.parents) {
    children.set(parent, [...(children.get(parent) ?? []), child])
  }
  const found = new Set<string>()
  const queue = [...(children.get(id) ?? [])]
  while (queue.length > 0) {
    const next = queue.shift() as string
    if (found.has(next)) continue
    found.add(next)
    queue.push(...(children.get(next) ?? []))
  }
  return found
}

/**
 * How many zone levels a node brings with it: 0 for a node that is not a
 * zone, 1 for a zone with no zone inside, and so on.
 */
function ownZoneLevels(hierarchy: Hierarchy<HierarchyNode>, id: string): number {
  const node = hierarchy.byId.get(id)
  if (!node || !isZone(node)) return 0
  const depth = hierarchy.depths.get(id) ?? 0
  let deepest = depth
  for (const descendant of descendantsOf(hierarchy, id)) {
    const other = hierarchy.byId.get(descendant)
    if (other && isZone(other)) deepest = Math.max(deepest, hierarchy.depths.get(descendant) ?? 0)
  }
  return deepest - depth + 1
}

/** The absolute box of a node. */
function absoluteBox(hierarchy: Hierarchy<HierarchyNode>, node: HierarchyNode) {
  const position = hierarchy.absolute.get(node.id) ?? node.position
  return { position, ...sizeOf(node) }
}

/**
 * The zone a node belongs in when its center is at `point`: the deepest zone
 * holding the point (the top-most one on a tie), leaving out the node itself
 * and what is inside it, and only where the nesting stays within
 * `MAX_ZONE_DEPTH` levels. Null when no zone holds it.
 */
export function zoneAt(
  hierarchy: Hierarchy<HierarchyNode>,
  point: Point,
  nodeId?: string,
): string | null {
  const excluded = nodeId ? descendantsOf(hierarchy, nodeId) : new Set<string>()
  if (nodeId) excluded.add(nodeId)
  const maxParentLevel = MAX_ZONE_DEPTH - (nodeId ? ownZoneLevels(hierarchy, nodeId) : 0)
  let best: { id: string; level: number } | null = null
  for (const node of hierarchy.byId.values()) {
    if (!isZone(node) || excluded.has(node.id)) continue
    const level = zoneLevel(hierarchy, node.id)
    if (level > maxParentLevel) continue
    const { position, width, height } = absoluteBox(hierarchy, node)
    const inside =
      point.x >= position.x &&
      point.x <= position.x + width &&
      point.y >= position.y &&
      point.y <= position.y + height
    // Later nodes are drawn on top, so they win a tie.
    if (inside && (!best || level >= best.level)) best = { id: node.id, level }
  }
  return best?.id ?? null
}

/** Where a node goes: its zone (none for the top level) and its position there. */
export interface Placement {
  id: string
  parentId: string | null
  position: Point
}

/**
 * The node moved into `parentId` (or to the top level for null) without
 * moving on screen: its position becomes relative to the new parent.
 */
export function placementIn(
  hierarchy: Hierarchy<HierarchyNode>,
  id: string,
  parentId: string | null,
): Placement {
  const absolute = hierarchy.absolute.get(id) ?? hierarchy.byId.get(id)?.position ?? { x: 0, y: 0 }
  const origin = parentId ? hierarchy.absolute.get(parentId) : undefined
  return {
    id,
    parentId,
    position: origin ? { x: absolute.x - origin.x, y: absolute.y - origin.y } : { ...absolute },
  }
}

/**
 * Where a node belongs after it was moved or created: the zone under its
 * center. Null when it already is where it belongs.
 */
export function adoptionOf(hierarchy: Hierarchy<HierarchyNode>, id: string): Placement | null {
  const node = hierarchy.byId.get(id)
  if (!node) return null
  const { position, width, height } = absoluteBox(hierarchy, node)
  const zone = zoneAt(hierarchy, { x: position.x + width / 2, y: position.y + height / 2 }, id)
  const current = hierarchy.parents.get(id) ?? null
  return zone === current ? null : placementIn(hierarchy, id, zone)
}

/**
 * A new zone around the given nodes (Ctrl/Cmd+G), with `ZONE_PADDING`
 * around them and room for the title. Of the chosen nodes, those whose zone
 * is also chosen move with it. The zone goes where they all were when they
 * shared a zone, else at the top level. Null when nothing can be grouped:
 * no nodes, or the zone would nest deeper than `MAX_ZONE_DEPTH` levels.
 */
export function groupIntoZone(
  nodes: readonly HierarchyNode[],
  ids: ReadonlySet<string>,
): { zone: ZoneNode; placements: Placement[] } | null {
  const hierarchy = readHierarchy(nodes)
  const members = nodes.filter((node) => {
    if (!ids.has(node.id)) return false
    // Skip nodes whose zone is chosen too: they move with it.
    let parent = hierarchy.parents.get(node.id)
    while (parent) {
      if (ids.has(parent)) return false
      parent = hierarchy.parents.get(parent)
    }
    return true
  })
  if (members.length === 0) return null

  const parentIds = new Set(members.map((node) => hierarchy.parents.get(node.id) ?? null))
  const parentId = parentIds.size === 1 ? [...parentIds][0] : null
  const level = parentId ? zoneLevel(hierarchy, parentId) + 1 : 1
  const deepest = Math.max(...members.map((node) => ownZoneLevels(hierarchy, node.id)))
  if (level + deepest > MAX_ZONE_DEPTH) return null

  const boxes = members.map((node) => absoluteBox(hierarchy, node))
  const left = Math.min(...boxes.map((box) => box.position.x)) - ZONE_PADDING
  const top = Math.min(...boxes.map((box) => box.position.y)) - ZONE_PADDING - ZONE_TITLE_SPACE
  const right = Math.max(...boxes.map((box) => box.position.x + box.width)) + ZONE_PADDING
  const bottom = Math.max(...boxes.map((box) => box.position.y + box.height)) + ZONE_PADDING
  const size = { width: right - left, height: bottom - top }
  const origin = parentId ? hierarchy.absolute.get(parentId) ?? { x: 0, y: 0 } : { x: 0, y: 0 }
  const created = createZoneNode({ x: left + size.width / 2, y: top + size.height / 2 }, size)
  const zone: ZoneNode = {
    ...created,
    position: { x: left - origin.x, y: top - origin.y },
    ...(parentId && { parentId }),
  }
  const placements = members.map((node) => {
    const absolute = hierarchy.absolute.get(node.id) ?? node.position
    return {
      id: node.id,
      parentId: zone.id,
      position: { x: absolute.x - left, y: absolute.y - top },
    }
  })
  return { zone, placements }
}

/**
 * Takes what is directly inside a zone out of it (Ctrl/Cmd+Shift+G, or
 * deleting only the zone): each child moves to the zone's own zone (or the
 * top level) without moving on screen.
 */
export function ungroupZone(nodes: readonly HierarchyNode[], zoneId: string): Placement[] {
  const hierarchy = readHierarchy(nodes)
  const outer = hierarchy.parents.get(zoneId) ?? null
  return nodes
    .filter((node) => hierarchy.parents.get(node.id) === zoneId)
    .map((node) => placementIn(hierarchy, node.id, outer))
}

/** A node with a new placement applied: `parentId` set, or removed for the top level. */
export function withPlacement<T extends HierarchyNode>(node: T, placement: Placement): T {
  const next = { ...node, position: placement.position }
  if (placement.parentId) next.parentId = placement.parentId
  else delete next.parentId
  return next
}

/**
 * What a deletion holding zones does (spec 40). `chosen` are the nodes the
 * user deleted themselves. With `everything`, what their zones hold goes
 * too, except locked nodes; with `zone`, it stays. Whatever stays while its
 * zone goes moves to the nearest zone that stays (or the top level) without
 * moving on screen.
 */
export function planZoneDeletion(
  nodes: readonly HierarchyNode[],
  chosen: ReadonlySet<string>,
  choice: "zone" | "everything",
  isLocked: (id: string) => boolean,
): { removed: Set<string>; placements: Placement[] } {
  const hierarchy = readHierarchy(nodes)
  const removed = new Set(chosen)
  if (choice === "everything") {
    for (const id of chosen) {
      for (const inside of descendantsOf(hierarchy, id)) {
        if (!isLocked(inside)) removed.add(inside)
      }
    }
  }
  const placements: Placement[] = []
  for (const node of nodes) {
    const parent = hierarchy.parents.get(node.id)
    if (removed.has(node.id) || !parent || !removed.has(parent)) continue
    let outer: string | undefined = parent
    while (outer && removed.has(outer)) outer = hierarchy.parents.get(outer)
    placements.push(placementIn(hierarchy, node.id, outer ?? null))
  }
  return { removed, placements }
}

/**
 * How many items the chosen zones hold (at any depth) that were not chosen
 * themselves: when there are any, deleting asks what to do with them.
 */
export function itemsLeftInside(
  nodes: readonly HierarchyNode[],
  chosen: ReadonlySet<string>,
): number {
  const hierarchy = readHierarchy(nodes)
  const inside = new Set<string>()
  for (const id of chosen) {
    for (const descendant of descendantsOf(hierarchy, id)) {
      if (!chosen.has(descendant)) inside.add(descendant)
    }
  }
  return inside.size
}

/**
 * The nodes with every parent before its children, links left as they are
 * (for a partial list, such as copies whose zone is not copied). Stable.
 */
export function parentsFirst<T extends HierarchyNode>(nodes: readonly T[]): T[] {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const depthOf = (node: T): number => {
    let depth = 0
    const seen = new Set([node.id])
    let parent = node.parentId ? byId.get(node.parentId) : undefined
    while (parent && !seen.has(parent.id)) {
      seen.add(parent.id)
      depth += 1
      parent = parent.parentId ? byId.get(parent.parentId) : undefined
    }
    return depth
  }
  return nodes
    .map((node, index) => ({ node, index, depth: depthOf(node) }))
    .sort((a, b) => a.depth - b.depth || a.index - b.index)
    .map(({ node }) => node)
}
