import { flowSlug } from "@/lib/canvas-flows"
import { connectionsBetween, type LldCanvas } from "@/lib/lld/canvas"
import {
  LLD_DOCUMENT_VERSION,
  LLD_LIMITS,
  type DesignFlow,
  type DesignFlowSet,
  type DesignFlowStep,
  type FlowDraft,
} from "@/lib/lld/schema"

// The project's flows (spec 53): named requests made of numbered steps, each
// matched to a canvas connection between its two components. Pure.

function cut(text: string): string {
  const value = text.replace(/\s+/g, " ").trim()
  return value.length > LLD_LIMITS.text ? `${value.slice(0, LLD_LIMITS.text - 1)}…` : value
}

/** A flow's key from its name ("Bob opens his short link" → "bob-opens-his-short-link"). */
export function flowKeyOf(name: string): string {
  return flowSlug(name)
}

/** The connection a step travels on: the one whose label matches the message, else the first. */
function matchConnection(canvas: LldCanvas, step: { from: string; to: string; message: string }): string | null {
  const candidates = connectionsBetween(canvas, step.from, step.to)
  if (candidates.length === 0) return null
  const message = step.message.trim().toLowerCase()
  const forward = candidates.filter((connection) => connection.source === step.from)
  const pool = forward.length > 0 ? forward : candidates
  const labelled = pool.find((connection) => connection.label && message.includes(connection.label.toLowerCase()))
  return (labelled ?? pool[0]).id
}

export interface MatchedFlows {
  flows: DesignFlow[]
  /** Steps dropped because a component is not on the canvas. */
  droppedSteps: number
}

/**
 * The model's flows, checked with code: steps naming a component that is not
 * on the canvas are dropped, every other step is matched to a connection
 * between its two components (either direction), or kept with `edgeId:
 * null` ("no connection on the canvas"). Keys come from the existing flow
 * the model updates (`existingKeys`) or from the name; duplicate keys and
 * flows left without steps are dropped. At most 20 steps per flow.
 */
export function matchFlows(
  drafts: readonly FlowDraft[],
  canvas: LldCanvas,
  existingKeys: ReadonlySet<string> = new Set(),
): MatchedFlows {
  const flows: DesignFlow[] = []
  const keys = new Set<string>()
  let droppedSteps = 0
  for (const draft of drafts) {
    const name = cut(draft.name)
    if (!name) continue
    const given = draft.key.trim()
    const key = given && existingKeys.has(given) ? given : flowKeyOf(name)
    if (keys.has(key)) continue
    const steps: DesignFlowStep[] = []
    for (const step of draft.steps) {
      if (!canvas.components.has(step.from) || !canvas.components.has(step.to) || step.from === step.to) {
        droppedSteps += 1
        continue
      }
      if (steps.length >= LLD_LIMITS.stepsPerFlow) {
        droppedSteps += 1
        continue
      }
      const response = cut(step.response)
      const note = cut(step.note)
      steps.push({
        from: step.from,
        to: step.to,
        message: cut(step.message),
        ...(response ? { response } : {}),
        ...(note ? { note } : {}),
        edgeId: matchConnection(canvas, step),
      })
    }
    if (steps.length === 0) continue
    keys.add(key)
    flows.push({ key, name, steps })
  }
  return { flows, droppedSteps }
}

/** Whether a flow has a step leaving or reaching `nodeId`. */
export function flowInvolves(flow: DesignFlow, nodeId: string): boolean {
  return flow.steps.some((step) => step.from === nodeId || step.to === nodeId)
}

/**
 * What a run for one component may change: flows it takes part in (updated
 * by key), plus at most 3 new ones that involve it. Others are dropped.
 */
export function limitFlowsForOne(
  flows: readonly DesignFlow[],
  nodeId: string,
  existingKeys: ReadonlySet<string>,
): DesignFlow[] {
  let fresh = 0
  return flows.filter((flow) => {
    if (!flowInvolves(flow, nodeId)) return false
    if (existingKeys.has(flow.key)) return true
    fresh += 1
    return fresh <= LLD_LIMITS.newFlowsForOne
  })
}

/**
 * Merges a run's flows into the latest set, read again just before saving,
 * so two runs at once rarely lose each other's work: flows are kept by key
 * and in their order, the run's flows replace those with the same key (last
 * writer wins), `removedKeys` (flows the run dropped from what it read) go,
 * new flows are added at the end, up to 12.
 */
export function mergeFlowSets(
  latest: DesignFlowSet | null,
  runFlows: readonly DesignFlow[],
  removedKeys: ReadonlySet<string> = new Set(),
): DesignFlowSet {
  const byKey = new Map(runFlows.map((flow) => [flow.key, flow]))
  const merged: DesignFlow[] = []
  for (const flow of latest?.flows ?? []) {
    if (removedKeys.has(flow.key) && !byKey.has(flow.key)) continue
    merged.push(byKey.get(flow.key) ?? flow)
    byKey.delete(flow.key)
  }
  for (const flow of runFlows) {
    if (byKey.has(flow.key)) merged.push(flow)
  }
  return { version: LLD_DOCUMENT_VERSION, flows: merged.slice(0, LLD_LIMITS.flows) }
}

/** Steps of a flow with no connection on the canvas. */
export function unconnectedSteps(flow: DesignFlow): number {
  return flow.steps.filter((step) => step.edgeId === null).length
}

/** The flows a component takes part in, by name. */
export function flowsOfComponent(set: DesignFlowSet | null, nodeId: string): DesignFlow[] {
  return (set?.flows ?? []).filter((flow) => flowInvolves(flow, nodeId))
}

/**
 * The steps of a stored flow checked against the live canvas: a step's
 * connection may have been deleted since, and a step between two
 * components may now have one. Components that are gone keep their steps
 * (the diagram shows them dashed).
 */
export function relinkFlow(flow: DesignFlow, canvas: LldCanvas): DesignFlow {
  const ids = new Set(canvas.connections.map((connection) => connection.id))
  return {
    ...flow,
    steps: flow.steps.map((step) => {
      if (step.edgeId && ids.has(step.edgeId)) return step
      if (!canvas.components.has(step.from) || !canvas.components.has(step.to)) return { ...step, edgeId: null }
      return { ...step, edgeId: matchConnection(canvas, step) }
    }),
  }
}
