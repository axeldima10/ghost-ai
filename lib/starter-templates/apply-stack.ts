import { isComponentNode } from "@/lib/canvas-nodes"
import {
  dialectOf,
  dialectVariant,
  slotTechnology,
  technologyProtocol,
  type TemplateStack,
} from "@/lib/starter-templates/stacks"
import type { CanvasTemplate, Link } from "@/lib/starter-templates/types"
import { technologyOf } from "@/lib/technologies"
import type { CanvasEdge, CanvasNode } from "@/types/canvas"

/** Local ID of a template connection. */
export function linkId(link: Pick<Link, "source" | "target">): string {
  return `${link.source}->${link.target}`
}

/**
 * The template in a stack (spec 51): every slot takes the stack's
 * technology, and the requests and protocols that depend on a store or
 * broker follow it. Layout, zones, notes and IDs never change. Pure.
 */
export function applyStack<T extends Pick<CanvasTemplate, "nodes" | "edges" | "slots" | "links">>(
  template: T,
  stack: TemplateStack,
): T {
  const techs = new Map<string, string | undefined>()
  const nodes = template.nodes.map((node): CanvasNode => {
    if (!isComponentNode(node)) return node
    const slot = template.slots[node.id]
    if (!slot) {
      techs.set(node.id, node.data.tech)
      return node
    }
    const tech = slotTechnology(slot, stack)
    techs.set(node.id, tech)
    // A worker stays a worker whatever its language; elsewhere the product
    // decides the kind (Pub/Sub is a topic, PostgreSQL a SQL database).
    const kind = slot === "service" ? node.data.kind : (technologyOf(tech)?.kind ?? node.data.kind)
    return { ...node, data: { ...node.data, tech, ...(kind && { kind }) } }
  })
  const links = new Map(template.links.map((link) => [linkId(link), link]))
  const edges = template.edges.map((edge): CanvasEdge => {
    const link = links.get(edge.id)
    if (!link) return edge
    const target = techs.get(link.target)
    const protocol =
      link.protocol ?? technologyProtocol(target) ?? technologyProtocol(techs.get(link.source))
    const label =
      typeof link.request === "string"
        ? link.request
        : dialectVariant(link.request, dialectOf(target))
    return { ...edge, data: { ...edge.data, label, ...(protocol && { protocol }) } }
  })
  return { ...template, nodes, edges }
}
