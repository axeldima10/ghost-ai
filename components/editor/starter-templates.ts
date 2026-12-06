import { facingSides } from "@/lib/canvas-edges"
import { GRID_X, GRID_Y } from "@/lib/canvas-layout"
import { DEFAULT_SHAPE_SIZES } from "@/lib/canvas-shapes"
import {
  CANVAS_EDGE_TYPE,
  CANVAS_NODE_TYPE,
  type CanvasEdge,
  type CanvasNode,
  type ComponentNode,
  type NodeColor,
  type NodeShape,
} from "@/types/canvas"

/** Message keys of the templates' names and descriptions (`editor.templates.items`). */
export type TemplateMessageKey = "microservices" | "ciCdPipeline" | "eventDriven"

/**
 * A predefined diagram the user can start a canvas from. Its name and
 * description are messages (`editor.templates.items.<messageKey>`); node and
 * edge labels are canvas content.
 */
export interface CanvasTemplate {
  id: string
  messageKey: TemplateMessageKey
  nodes: CanvasNode[]
  edges: CanvasEdge[]
}

/** A node centered on grid cell (`col`, `row`), at its shape's default size. */
function node(
  id: string,
  label: string,
  shape: NodeShape,
  color: NodeColor,
  col: number,
  row: number,
): ComponentNode {
  const { width, height } = DEFAULT_SHAPE_SIZES[shape]
  return {
    id,
    type: CANVAS_NODE_TYPE,
    position: { x: col * GRID_X - width / 2, y: row * GRID_Y - height / 2 },
    width,
    height,
    data: { label, color, shape },
  }
}

/**
 * Builds a template from its nodes and `[source, target, label?]` edge
 * tuples; edge IDs and handles are derived from the node positions.
 */
function template(
  meta: Pick<CanvasTemplate, "id" | "messageKey">,
  nodes: CanvasNode[],
  links: [source: string, target: string, label?: string][],
): CanvasTemplate {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const edges = links.map(([source, target, label = ""]): CanvasEdge => {
    const sourceNode = byId.get(source)
    const targetNode = byId.get(target)
    if (!sourceNode || !targetNode) {
      throw new Error(`Template ${meta.id}: unknown edge ${source} → ${target}`)
    }
    const [sourceHandle, targetHandle] = facingSides(sourceNode, targetNode)
    return {
      id: `${source}->${target}`,
      type: CANVAS_EDGE_TYPE,
      source,
      target,
      sourceHandle,
      targetHandle,
      data: { label },
    }
  })
  return { ...meta, nodes, edges }
}

export const CANVAS_TEMPLATES: CanvasTemplate[] = [
  template(
    {
      id: "microservices",
      messageKey: "microservices",
    },
    [
      node("client", "Client", "pill", "neutral", 0, 1),
      node("gateway", "API Gateway", "hexagon", "blue", 1, 1),
      node("auth", "Auth Service", "rectangle", "purple", 2, 0),
      node("users", "User Service", "rectangle", "purple", 2, 1),
      node("orders", "Order Service", "rectangle", "purple", 2, 2),
      node("cache", "Session Cache", "cylinder", "orange", 3, 0),
      node("users-db", "Users DB", "cylinder", "green", 3, 1),
      node("orders-db", "Orders DB", "cylinder", "green", 3, 2),
      node("queue", "Message Queue", "pill", "teal", 2, 3),
    ],
    [
      ["client", "gateway", "HTTPS"],
      ["gateway", "auth"],
      ["gateway", "users"],
      ["gateway", "orders"],
      ["auth", "cache"],
      ["users", "users-db"],
      ["orders", "orders-db"],
      ["orders", "queue", "publish"],
    ],
  ),
  template(
    {
      id: "ci-cd-pipeline",
      messageKey: "ciCdPipeline",
    },
    [
      node("commit", "Commit", "circle", "neutral", 0, 0),
      node("build", "Build", "rectangle", "blue", 1, 0),
      node("tests", "Unit tests", "rectangle", "blue", 2, 0),
      node("tests-pass", "Pass?", "diamond", "orange", 3, 0),
      node("staging", "Deploy to staging", "rectangle", "purple", 3, 1),
      node("e2e", "Integration tests", "rectangle", "blue", 2, 1),
      node("approve", "Approved?", "diamond", "orange", 1, 1),
      node("production", "Deploy to production", "pill", "green", 0, 1),
      node("notify", "Notify team", "rectangle", "red", 3, -1),
    ],
    [
      ["commit", "build"],
      ["build", "tests"],
      ["tests", "tests-pass"],
      ["tests-pass", "staging", "yes"],
      ["tests-pass", "notify", "no"],
      ["staging", "e2e"],
      ["e2e", "approve"],
      ["approve", "production", "yes"],
    ],
  ),
  template(
    {
      id: "event-driven",
      messageKey: "eventDriven",
    },
    [
      node("web", "Web App", "rectangle", "neutral", 0, 0),
      node("payments", "Payment Service", "rectangle", "neutral", 0, 2),
      node("bus", "Event Bus", "hexagon", "teal", 1, 1),
      node("email", "Email Worker", "rectangle", "pink", 2, 0),
      node("inventory", "Inventory Service", "rectangle", "purple", 2, 1),
      node("analytics", "Analytics", "rectangle", "blue", 2, 2),
      node("inventory-db", "Inventory DB", "cylinder", "green", 3, 1),
      node("warehouse", "Data Warehouse", "cylinder", "green", 3, 2),
    ],
    [
      ["web", "bus", "order.created"],
      ["payments", "bus", "payment.settled"],
      ["bus", "email"],
      ["bus", "inventory"],
      ["bus", "analytics"],
      ["inventory", "inventory-db"],
      ["analytics", "warehouse"],
    ],
  ),
]

let importCounter = 0

/**
 * Copies a template's nodes and edges with IDs unique to this import, so
 * importing the same template twice never reuses IDs already in the room.
 */
export function instantiateTemplate(
  canvasTemplate: CanvasTemplate,
): { nodes: CanvasNode[]; edges: CanvasEdge[] } {
  importCounter += 1
  const prefix = `${canvasTemplate.id}-${Date.now().toString(36)}-${importCounter}`
  const scoped = (id: string) => `${prefix}-${id}`

  // Zones (spec 40) are scoped too, so children keep pointing at them.
  function scopedNode<T extends CanvasNode>(n: T): T {
    return {
      ...n,
      id: scoped(n.id),
      ...(n.parentId && { parentId: scoped(n.parentId) }),
      position: { ...n.position },
      data: { ...n.data },
    }
  }

  return {
    nodes: canvasTemplate.nodes.map(scopedNode),
    edges: canvasTemplate.edges.map((e) => ({
      ...e,
      id: scoped(e.id),
      source: scoped(e.source),
      target: scoped(e.target),
      data: { label: e.data?.label ?? "" },
    })),
  }
}
