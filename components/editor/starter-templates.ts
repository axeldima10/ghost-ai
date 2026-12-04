import { DEFAULT_SHAPE_SIZES } from "@/lib/canvas-shapes"
import {
  CANVAS_EDGE_TYPE,
  CANVAS_NODE_TYPE,
  NODE_COLORS,
  type CanvasEdge,
  type CanvasNode,
  type NodeColor,
  type NodeShape,
} from "@/types/canvas"

/** A predefined diagram the user can start a canvas from. */
export interface CanvasTemplate {
  id: string
  name: string
  description: string
  nodes: CanvasNode[]
  edges: CanvasEdge[]
}

type NodeColorName = (typeof NODE_COLORS)[number]["name"]

/** Fill of the named `NODE_COLORS` pair. */
function colorOf(name: NodeColorName): NodeColor {
  return NODE_COLORS.find((color) => color.name === name)!.fill
}

/** Distance between grid cells, in canvas units (cell centers). */
const GRID_X = 240
const GRID_Y = 160

/** A node centered on grid cell (`col`, `row`), at its shape's default size. */
function node(
  id: string,
  label: string,
  shape: NodeShape,
  color: NodeColorName,
  col: number,
  row: number,
): CanvasNode {
  const { width, height } = DEFAULT_SHAPE_SIZES[shape]
  return {
    id,
    type: CANVAS_NODE_TYPE,
    position: { x: col * GRID_X - width / 2, y: row * GRID_Y - height / 2 },
    width,
    height,
    data: { label, color: colorOf(color), shape },
  }
}

type HandleSide = "top" | "right" | "bottom" | "left"

function centerOf(canvasNode: CanvasNode): { x: number; y: number } {
  return {
    x: canvasNode.position.x + (canvasNode.width ?? 0) / 2,
    y: canvasNode.position.y + (canvasNode.height ?? 0) / 2,
  }
}

/** The sides facing each other, so edges leave and enter the nearest handles. */
function facingSides(
  source: CanvasNode,
  target: CanvasNode,
): [HandleSide, HandleSide] {
  const from = centerOf(source)
  const to = centerOf(target)
  const dx = to.x - from.x
  const dy = to.y - from.y
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0 ? ["right", "left"] : ["left", "right"]
  }
  return dy >= 0 ? ["bottom", "top"] : ["top", "bottom"]
}

/**
 * Builds a template from its nodes and `[source, target, label?]` edge
 * tuples; edge IDs and handles are derived from the node positions.
 */
function template(
  meta: Pick<CanvasTemplate, "id" | "name" | "description">,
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
      name: "Microservices",
      description:
        "An API gateway routing clients to independent services, each with its own data store, plus a shared queue.",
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
      name: "CI/CD pipeline",
      description:
        "From commit to production: build, test, staging and an approval gate, with failure notifications.",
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
      name: "Event-driven system",
      description:
        "Producers publish events to a central bus; independent consumers react and update their own stores.",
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

  return {
    nodes: canvasTemplate.nodes.map((n) => ({
      ...n,
      id: scoped(n.id),
      position: { ...n.position },
      data: { ...n.data },
    })),
    edges: canvasTemplate.edges.map((e) => ({
      ...e,
      id: scoped(e.id),
      source: scoped(e.source),
      target: scoped(e.target),
      data: { label: e.data?.label ?? "" },
    })),
  }
}
