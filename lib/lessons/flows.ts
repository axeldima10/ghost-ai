import { computeFlows, type CanvasFlow, type FlowEdge, type FlowNode, type FlowStep } from "@/lib/canvas-flows"
import { importGroups } from "@/lib/lessons/match"
import { TEMPLATE_SCENARIOS } from "@/lib/lessons/scenarios"
import { SCENARIO_READ_MS, type TemplateScenarios } from "@/lib/lessons/types"

/**
 * The request paths of a canvas (spec 47b): the hand-written scenarios of
 * each imported template first, then the computed flows (spec 47) of the
 * entry points that belong to no imported template with scenarios. Pure.
 */
export function playableFlows(
  nodes: readonly FlowNode[],
  edges: readonly FlowEdge[],
  sources: readonly TemplateScenarios[] = TEMPLATE_SCENARIOS,
): CanvasFlow[] {
  const scenarios = findScenarioFlows(nodes, edges, sources)
  const covered = new Set<string>()
  for (const source of sources) {
    for (const group of importGroups(source, nodes, edges)) {
      for (const id of group.nodes.values()) covered.add(id)
    }
  }
  const computed = computeFlows(nodes, edges).filter((flow) => !covered.has(flow.entryId))
  return [...scenarios, ...computed]
}

/**
 * Each scenario whose connections are all still on the canvas, as a flow:
 * one step per hop, a response travelling its connection back.
 */
export function findScenarioFlows(
  nodes: readonly FlowNode[],
  edges: readonly FlowEdge[],
  sources: readonly TemplateScenarios[] = TEMPLATE_SCENARIOS,
): CanvasFlow[] {
  const edgeById = new Map(edges.map((edge) => [edge.id, edge]))
  const flows: CanvasFlow[] = []
  for (const source of sources) {
    const groups = importGroups(source, nodes, edges).sort((a, b) => a.prefix.localeCompare(b.prefix))
    for (const group of groups) {
      const locals: Record<string, string> = {}
      for (const [local, id] of group.nodes) locals[id] = local
      for (const scenario of source.scenarios) {
        const steps: FlowStep[] = []
        for (const hop of scenario.hops) {
          const id = group.edges.get(hop.edge)
          const edge = id ? edgeById.get(id) : undefined
          if (!edge) break
          const back = hop.back === true
          steps.push({
            number: steps.length + 1,
            edgeId: edge.id,
            source: back ? edge.target : edge.source,
            target: back ? edge.source : edge.target,
            action: edge.data?.label ?? "",
            protocol: edge.data?.protocol,
            flow: edge.data?.flow,
            note: edge.data?.note,
            reversed: back,
            twoWay: false,
            readMs: SCENARIO_READ_MS,
            back,
          })
        }
        if (steps.length !== scenario.hops.length) continue
        const componentIds = [steps[0].source]
        for (const step of steps) {
          if (!componentIds.includes(step.target)) componentIds.push(step.target)
        }
        flows.push({
          id: `${group.prefix}:${scenario.id}`,
          entryId: steps[0].source,
          name: "",
          steps,
          remaining: 0,
          componentIds,
          scenario: { messageKey: source.messageKey, scenarioId: scenario.id, locals },
        })
      }
    }
  }
  return flows
}
