import { isComponentNode } from "@/lib/canvas-nodes"
import { componentNameOf } from "@/lib/lld/basis"
import { designTypeOf, type DesignType } from "@/lib/lld/schema"
import { isComponentKind } from "@/lib/node-details"
import type { CanvasEdge, CanvasNode, ComponentKind } from "@/types/canvas"

// The canvas as low-level design sees it (spec 53): components with their
// design type, and which pairs are connected. Pure.

export interface LldComponent {
  id: string
  /** Label, else the kind's English name. */
  name: string
  kind: ComponentKind | null
  tech: string
  designType: DesignType | null
}

export interface LldConnection {
  id: string
  source: string
  target: string
  label: string
}

export interface LldCanvas {
  components: Map<string, LldComponent>
  connections: LldConnection[]
}

type CanvasLikeNode = Pick<CanvasNode, "id" | "type" | "data">
type CanvasLikeEdge = Pick<CanvasEdge, "id" | "source" | "target" | "data">

export function lldCanvasOf(nodes: readonly CanvasLikeNode[], edges: readonly CanvasLikeEdge[]): LldCanvas {
  const components = new Map<string, LldComponent>()
  for (const node of nodes) {
    if (!isComponentNode(node)) continue
    const kind = isComponentKind(node.data.kind) ? node.data.kind : null
    components.set(node.id, {
      id: node.id,
      name: componentNameOf(node),
      kind,
      tech: node.data.tech ?? "",
      designType: designTypeOf(kind ?? undefined),
    })
  }
  const connections = edges
    .filter((edge) => components.has(edge.source) && components.has(edge.target))
    .map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      label: (edge.data?.label ?? "").replace(/\s+/g, " ").trim(),
    }))
  return { components, connections }
}

/** The connections between two components, in either direction. */
export function connectionsBetween(canvas: LldCanvas, a: string, b: string): LldConnection[] {
  return canvas.connections.filter(
    (connection) =>
      (connection.source === a && connection.target === b) ||
      (connection.source === b && connection.target === a),
  )
}

/** The components connected to `id`, in canvas order, each once. */
export function neighboursOf(canvas: LldCanvas, id: string): string[] {
  const out: string[] = []
  for (const connection of canvas.connections) {
    const other =
      connection.source === id ? connection.target : connection.target === id ? connection.source : null
    if (other && other !== id && !out.includes(other)) out.push(other)
  }
  return out
}

/** The components that can be designed (they have a design type). */
export function designableComponents(canvas: LldCanvas): LldComponent[] {
  return [...canvas.components.values()].filter((component) => component.designType !== null)
}
