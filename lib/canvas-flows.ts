import { isComponentNode } from "@/lib/canvas-nodes"
import { readHierarchy, type HierarchyNode } from "@/lib/canvas-zones"
import { edgeArrowheadsOf } from "@/lib/edge-style"
import { componentKindOf } from "@/lib/system-components"
import type { Point } from "@/lib/canvas-layout"
import type { CanvasEdgeData, CanvasNode, ComponentKind, EdgeFlow } from "@/types/canvas"

/**
 * The flows of a diagram (spec 47): how a request travels through it, one
 * connection at a time, derived from what the canvas already stores (edge
 * semantics of spec 38). Pure and never stored: play mode and the animated
 * export compute them from a snapshot.
 *
 * - An entry point is a component with no incoming connection (a two-way
 *   connection counts both ways), or a client (the catalog's "clients"
 *   category: web, mobile and desktop apps, users, admins). Entry points are
 *   ordered left to right, then top to bottom.
 * - One flow per entry point that reaches at least one connection. Its steps
 *   follow the connections breadth-first in the direction of their arrows;
 *   connections leaving the same component are ordered sync, stream, async,
 *   replication, dependency (no flow counts as sync), then by target
 *   position. Each connection plays once per flow, so cycles stop there.
 * - At most `MAX_FLOW_STEPS` steps; the rest is counted in `remaining`.
 * - Only components take part: zones, notes and free text never do
 *   (components inside zones do, at their absolute position).
 */

/** Longest flow played or exported; longer flows stop with "…and N more". */
export const MAX_FLOW_STEPS = 40

/** Order of connections leaving the same component. */
export const FLOW_ORDER: readonly EdgeFlow[] = [
  "sync",
  "stream",
  "async",
  "replication",
  "dependency",
]

/** One connection travelled: from `source` to `target` (the travel direction). */
export interface FlowStep {
  /** 1-based position in the flow. */
  number: number
  edgeId: string
  /** The component the request leaves. */
  source: string
  /** The component it reaches. */
  target: string
  /** The connection's action ("reads profile"), "" when unlabeled. */
  action: string
  protocol?: string
  flow?: EdgeFlow
  note?: string
  /**
   * The travel goes against the stored direction of the connection (an
   * arrow at its start only, or the way back of a two-way one): its drawn
   * path runs from `target` to `source`.
   */
  reversed: boolean
  /** Arrows at both ends: the packet goes back after reaching the target. */
  twoWay: boolean
  /** Extra rest to read the step (scenario hops, spec 47b). */
  readMs?: number
  /** The response of a scenario hop: travels the connection back. */
  back?: boolean
}

/** What a designed flow says (spec 53): written by the model, shown as is. */
export interface DesignedFlowText {
  name: string
  /** Per played step: the message (or the response, on a step back). */
  messages: string[]
  /** Per played step: the step's note, "" when none. */
  notes: string[]
  /** Steps with no connection on the canvas, not played. */
  skipped: number
}

/** What makes a flow a hand-written scenario (spec 47b); texts by these keys. */
export interface FlowScenario {
  messageKey: string
  scenarioId: string
  /** Canvas component ID → the template's local ID, for the role texts. */
  locals: Record<string, string>
}

export interface CanvasFlow {
  /** Unique among the flows: the entry's ID for a computed flow. */
  id: string
  /** The component the request starts from. */
  entryId: string
  /** Set on a hand-written scenario (spec 47b). */
  scenario?: FlowScenario
  /** Set on a designed flow (spec 53): its own name, and each step's message. */
  designed?: DesignedFlowText
  /** The entry component's label as on the canvas ("" when unnamed). */
  name: string
  /** The entry component's kind, for a name when it has no label. */
  kind?: ComponentKind
  steps: FlowStep[]
  /** Connections past `MAX_FLOW_STEPS`, not played. */
  remaining: number
  /** Components the played steps touch, entry first, in visiting order. */
  componentIds: string[]
}

/** What the flows need from a node. */
export type FlowNode = HierarchyNode & Pick<CanvasNode, "type" | "data">

/** What the flows need from a connection. */
export interface FlowEdge {
  id: string
  source: string
  target: string
  data?: Partial<CanvasEdgeData>
}

/** A connection as a way out of a component. */
interface Exit {
  edge: FlowEdge
  to: string
  reversed: boolean
  twoWay: boolean
}

/** Which ways a connection can be travelled, from its arrowheads. */
function directionsOf(edge: FlowEdge): Exit[] {
  const heads = edgeArrowheadsOf(edge.data)
  const atStart = heads.start !== "none"
  const atEnd = heads.end !== "none"
  if (atStart && atEnd) {
    return [
      { edge, to: edge.target, reversed: false, twoWay: true },
      { edge, to: edge.source, reversed: true, twoWay: true },
    ]
  }
  // An arrow at the start only points back at the source.
  if (atStart) return [{ edge, to: edge.source, reversed: true, twoWay: false }]
  // An arrow at the end, or no arrow at all: the stored direction.
  return [{ edge, to: edge.target, reversed: false, twoWay: false }]
}

/** The component a way out leaves from. */
function fromOf(exit: Exit): string {
  return exit.reversed ? exit.edge.target : exit.edge.source
}

function flowRank(flow: EdgeFlow | undefined): number {
  return FLOW_ORDER.indexOf(flow ?? "sync")
}

/** Left to right, then top to bottom. */
function comparePositions(a: Point | undefined, b: Point | undefined): number {
  const ax = a?.x ?? 0
  const bx = b?.x ?? 0
  if (ax !== bx) return ax - bx
  return (a?.y ?? 0) - (b?.y ?? 0)
}

function isClient(node: FlowNode): boolean {
  if (!isComponentNode(node)) return false
  const kind = node.data.kind
  return kind !== undefined && componentKindOf(kind).category === "clients"
}

/** The flows of a canvas, one per entry point that reaches a connection. */
export function computeFlows(
  nodes: readonly FlowNode[],
  edges: readonly FlowEdge[],
): CanvasFlow[] {
  const components = nodes.filter((node) => isComponentNode(node))
  const componentIds = new Set(components.map((node) => node.id))
  const { absolute } = readHierarchy(nodes)

  // Ways out of each component, and whether anything comes in.
  const exits = new Map<string, Exit[]>()
  const hasIncoming = new Set<string>()
  for (const edge of edges) {
    if (!componentIds.has(edge.source) || !componentIds.has(edge.target)) continue
    for (const exit of directionsOf(edge)) {
      const from = fromOf(exit)
      const list = exits.get(from) ?? []
      list.push(exit)
      exits.set(from, list)
      hasIncoming.add(exit.to)
    }
  }
  if (exits.size === 0) return []

  const entries = components
    .filter((node) => !hasIncoming.has(node.id) || isClient(node))
    .sort((a, b) => comparePositions(absolute.get(a.id), absolute.get(b.id)) || a.id.localeCompare(b.id))

  const orderExits = (list: readonly Exit[]) =>
    [...list].sort(
      (a, b) =>
        flowRank(a.edge.data?.flow) - flowRank(b.edge.data?.flow) ||
        comparePositions(absolute.get(a.to), absolute.get(b.to)) ||
        a.edge.id.localeCompare(b.edge.id),
    )

  const flows: CanvasFlow[] = []
  for (const entry of entries) {
    const allSteps = walk(entry.id, exits, orderExits)
    if (allSteps.length === 0) continue
    const steps = allSteps.slice(0, MAX_FLOW_STEPS)
    const visited = [entry.id]
    for (const step of steps) {
      if (!visited.includes(step.target)) visited.push(step.target)
    }
    const data = isComponentNode(entry) ? entry.data : undefined
    flows.push({
      id: entry.id,
      name: (data?.label ?? "").trim(),
      kind: data?.kind,
      steps,
      entryId: entry.id,
      remaining: allSteps.length - steps.length,
      componentIds: visited,
    })
  }
  return flows
}

/** Breadth-first walk from `start`: every reachable connection once. */
function walk(
  start: string,
  exits: ReadonlyMap<string, Exit[]>,
  orderExits: (list: readonly Exit[]) => Exit[],
): FlowStep[] {
  const steps: FlowStep[] = []
  const played = new Set<string>()
  const reached = new Set([start])
  const queue = [start]
  while (queue.length > 0) {
    const from = queue.shift() as string
    for (const exit of orderExits(exits.get(from) ?? [])) {
      if (played.has(exit.edge.id)) continue
      played.add(exit.edge.id)
      const data = exit.edge.data
      steps.push({
        number: steps.length + 1,
        edgeId: exit.edge.id,
        source: from,
        target: exit.to,
        action: (data?.label ?? "").trim(),
        ...(data?.protocol && { protocol: data.protocol }),
        ...(data?.flow && { flow: data.flow }),
        ...(data?.note && { note: data.note }),
        reversed: exit.reversed,
        twoWay: exit.twoWay,
      })
      if (!reached.has(exit.to)) {
        reached.add(exit.to)
        queue.push(exit.to)
      }
    }
  }
  return steps
}

/** Letters, digits and dashes, for file names ("From Browser" → "from-browser"). */
export function flowSlug(text: string): string {
  return (
    text
      .normalize("NFKD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48)
      .replace(/-+$/, "") || "flow"
  )
}
