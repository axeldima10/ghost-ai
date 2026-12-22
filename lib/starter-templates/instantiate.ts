import { readHierarchy } from "@/lib/canvas-zones"
import { layoutSizeOf } from "@/lib/design-review"
import type { CanvasEdge, CanvasNode, CanvasSnapshot } from "@/types/canvas"

/** Space left between existing content and a template added next to it. */
export const APPEND_GAP = 240

interface Bounds {
  left: number
  top: number
  right: number
}

/** Bounds of the nodes on screen (positions inside zones made absolute). */
function boundsOf(nodes: readonly CanvasNode[]): Bounds | null {
  if (nodes.length === 0) return null
  const { absolute } = readHierarchy(nodes)
  const boxes = nodes.map((node) => ({
    position: absolute.get(node.id) ?? node.position,
    width: layoutSizeOf(node).width,
  }))
  return {
    left: Math.min(...boxes.map((box) => box.position.x)),
    top: Math.min(...boxes.map((box) => box.position.y)),
    right: Math.max(...boxes.map((box) => box.position.x + box.width)),
  }
}

/**
 * The diagram moved so it sits to the right of `existing` ("Add to canvas"),
 * `APPEND_GAP` away and top-aligned with it. Only top-level nodes move:
 * what is inside a zone keeps its position relative to the zone. Unchanged
 * when the canvas is empty.
 */
export function placeBeside(
  existing: readonly CanvasNode[],
  diagram: CanvasSnapshot,
): CanvasSnapshot {
  const target = boundsOf(existing)
  const own = boundsOf(diagram.nodes)
  if (!target || !own) return diagram
  const dx = target.right + APPEND_GAP - own.left
  const dy = target.top - own.top
  return {
    nodes: diagram.nodes.map((node) =>
      node.parentId
        ? node
        : { ...node, position: { x: node.position.x + dx, y: node.position.y + dy } },
    ),
    edges: diagram.edges,
  }
}

let importCounter = 0

/**
 * Copies a template's nodes and edges with IDs unique to this import, so
 * importing the same template twice never reuses IDs already in the room.
 * `parentId` links follow their zone's new ID, and every node and edge
 * field is kept. `diagram` is the template as it will be imported (in the
 * user's language, maybe moved); the template's own data by default.
 * `stamp` replaces the current time for a copy that never reaches a room
 * (the prerendered home page cannot read the clock).
 */
export function instantiateTemplate(
  template: { id: string } & CanvasSnapshot,
  diagram: CanvasSnapshot = template,
  stamp: string = Date.now().toString(36),
): CanvasSnapshot {
  importCounter += 1
  const prefix = `${template.id}-${stamp}-${importCounter}`
  const scoped = (id: string) => `${prefix}-${id}`

  function scopedNode(node: CanvasNode): CanvasNode {
    return {
      ...node,
      id: scoped(node.id),
      ...(node.parentId && { parentId: scoped(node.parentId) }),
      position: { ...node.position },
      data: { ...node.data },
    } as CanvasNode
  }

  return {
    nodes: diagram.nodes.map(scopedNode),
    edges: diagram.edges.map(
      (edge): CanvasEdge => ({
        ...edge,
        id: scoped(edge.id),
        source: scoped(edge.source),
        target: scoped(edge.target),
        data: edge.data ? { ...edge.data } : { label: "" },
      }),
    ),
  }
}
