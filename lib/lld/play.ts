import type { CanvasFlow, FlowEdge, FlowStep } from "@/lib/canvas-flows"
import type { DesignFlow } from "@/lib/lld/schema"

// Designed flows in play mode (spec 53, decision L4): each step plays on its
// connection with its message, a response travels the connection back, and
// steps with no connection on the canvas are skipped (counted). Pure.

/** Rest on each designed step, so its message can be read (as scenario hops). */
const DESIGNED_READ_MS = 1600

/** The project's designed flows that can be played on this canvas, as play flows. */
export function designedPlayFlows(flows: readonly DesignFlow[], edges: readonly FlowEdge[]): CanvasFlow[] {
  const edgeById = new Map(edges.map((edge) => [edge.id, edge]))
  const out: CanvasFlow[] = []
  for (const flow of flows) {
    const steps: FlowStep[] = []
    const messages: string[] = []
    const notes: string[] = []
    let skipped = 0
    for (const designed of flow.steps) {
      const edge = designed.edgeId ? edgeById.get(designed.edgeId) : undefined
      // The connection must still join the step's two components.
      const joins =
        edge &&
        ((edge.source === designed.from && edge.target === designed.to) ||
          (edge.source === designed.to && edge.target === designed.from))
      if (!edge || !joins) {
        skipped += 1
        continue
      }
      const reversed = edge.source !== designed.from
      const common = {
        edgeId: edge.id,
        action: edge.data?.label ?? "",
        protocol: edge.data?.protocol,
        flow: edge.data?.flow,
        twoWay: false,
        readMs: DESIGNED_READ_MS,
      }
      steps.push({ ...common, number: steps.length + 1, source: designed.from, target: designed.to, reversed })
      messages.push(designed.message)
      notes.push(designed.note ?? "")
      if (designed.response?.trim()) {
        steps.push({
          ...common,
          number: steps.length + 1,
          source: designed.to,
          target: designed.from,
          reversed: !reversed,
          back: true,
        })
        messages.push(designed.response)
        notes.push("")
      }
    }
    if (steps.length === 0) continue
    const componentIds = [steps[0].source]
    for (const step of steps) {
      if (!componentIds.includes(step.target)) componentIds.push(step.target)
    }
    out.push({
      id: `designed:${flow.key}`,
      entryId: steps[0].source,
      name: "",
      steps,
      remaining: 0,
      componentIds,
      designed: { name: flow.name, messages, notes, skipped },
    })
  }
  return out
}
