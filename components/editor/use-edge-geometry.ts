"use client"

import { useStore, type ReactFlowState } from "@xyflow/react"

import { geometryEdgeOf, geometryNodeOf } from "@/lib/canvas-geometry"
import { layoutEdges, type EdgeGeometry, type GeometryNode } from "@/lib/edge-geometry"
import type { CanvasEdge } from "@/types/canvas"

export { geometryEdgeOf }

type InternalNode = ReactFlowState["nodeLookup"] extends Map<string, infer Node> ? Node : never

/** What the edge layout needs from React Flow's measured nodes. */
export function geometryNodesOf(nodeLookup: ReactFlowState["nodeLookup"]): GeometryNode[] {
  const out: GeometryNode[] = []
  for (const node of nodeLookup.values() as Iterable<InternalNode>) {
    if (node.hidden) continue
    const width = node.measured.width ?? node.width ?? 0
    const height = node.measured.height ?? node.height ?? 0
    if (width <= 0 || height <= 0) continue
    const box = { x: node.internals.positionAbsolute.x, y: node.internals.positionAbsolute.y, width, height }
    out.push(geometryNodeOf(node.id, node.type, node.data, box))
  }
  return out
}

// One layout per (nodes, edges) state, shared by every edge's selector.
let cached: { nodes: unknown; edges: unknown; result: Map<string, EdgeGeometry> } | null = null

function selectLayout(state: ReactFlowState): Map<string, EdgeGeometry> {
  if (cached && cached.nodes === state.nodes && cached.edges === state.edges) return cached.result
  const result = layoutEdges(
    geometryNodesOf(state.nodeLookup),
    (state.edges as CanvasEdge[]).map(geometryEdgeOf),
  )
  cached = { nodes: state.nodes, edges: state.edges, result }
  return result
}

function sameGeometry(a: EdgeGeometry | undefined, b: EdgeGeometry | undefined): boolean {
  if (!a || !b) return a === b
  return (
    a.path === b.path &&
    a.source.side === b.source.side &&
    a.target.side === b.target.side &&
    a.bendHandle?.x === b.bendHandle?.x &&
    a.bendHandle?.y === b.bendHandle?.y
  )
}

/**
 * An edge's ends and path (spec 50), from the layout of the whole canvas:
 * computed once per change of nodes or edges, shared by every edge.
 * Undefined until both nodes are measured.
 */
export function useEdgeGeometry(id: string): EdgeGeometry | undefined {
  return useStore((state) => selectLayout(state).get(id), sameGeometry)
}
