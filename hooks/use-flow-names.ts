"use client"

import { useMemo } from "react"

import { useTranslations } from "next-intl"

import type { CanvasFlow, FlowStep } from "@/lib/canvas-flows"
import { isComponentNode } from "@/lib/canvas-nodes"
import { edgeProtocolName } from "@/lib/edge-protocols"
import { hopMessage, type HopMessage } from "@/lib/lessons"
import type { CanvasNode } from "@/types/canvas"

/** The root translator, for keys that are data (`canvas:check` checks they exist). */
export type RawTranslate = ((key: string, values?: Record<string, string | number>) => string) & {
  raw: (key: string) => unknown
  has: (key: string) => boolean
}

/**
 * The names and sentences of request paths, as play mode and the videos
 * show them: a component's label, else its kind's name.
 */
export function flowNamesOf(t: RawTranslate, nodes: readonly CanvasNode[]) {
  const byId = new Map(nodes.map((node) => [node.id, node]))

  const componentName = (id: string): string => {
    const node = byId.get(id)
    if (!node || !isComponentNode(node)) return t("play.unnamed")
    const label = node.data.label.trim()
    if (label) return label
    return node.data.kind ? t(`canvas.components.kinds.${node.data.kind}`) : t("play.unnamed")
  }

  const flowName = (flow: CanvasFlow): string => {
    if (flow.designed) return flow.designed.name
    if (flow.scenario) {
      return String(t.raw(`scenarios.${flow.scenario.messageKey}.${flow.scenario.scenarioId}.name`))
    }
    return t("play.flowName", { name: componentName(flow.entryId) })
  }

  /**
   * A scenario hop's message and sentence (spec 47b), or a designed step's
   * message and note (spec 53); null on a computed flow.
   */
  const hopText = (flow: CanvasFlow, index: number) => {
    if (flow.designed) {
      return { message: flow.designed.messages[index] ?? "", explain: flow.designed.notes[index] ?? "" }
    }
    if (!flow.scenario) return null
    const key = `scenarios.${flow.scenario.messageKey}.${flow.scenario.scenarioId}.hops.${index + 1}`
    // Read from the canvas as it is now: the store's technology decides
    // how the request is written (spec 51).
    const message = hopMessage(t.raw(`${key}.message`) as HopMessage, flow, flow.steps[index], (id) => byId.get(id))
    return { message, explain: String(t.raw(`${key}.explain`)) }
  }

  /** "protocol · flow · note", each when set. */
  const stepDetails = (step: FlowStep): string =>
    [
      step.protocol ? edgeProtocolName(step.protocol) : "",
      step.flow ? t(`play.flows.${step.flow}`) : "",
      step.note ?? "",
    ]
      .filter(Boolean)
      .join(" · ")

  /**
   * A component's kind and its role: in this architecture for a scenario
   * (spec 47b), else what its kind is for, with its own description.
   */
  const componentIntro = (id: string, flow?: CanvasFlow) => {
    const node = byId.get(id)
    if (!node || !isComponentNode(node)) return null
    const { kind } = node.data
    const kindName = kind ? t(`canvas.components.kinds.${kind}`) : null
    const local = flow?.scenario?.locals[id]
    const roleKey = local ? `scenarios.${flow?.scenario?.messageKey}.roles.${local}` : null
    if (roleKey && t.has(roleKey)) return { kind: kindName, role: String(t.raw(roleKey)), description: null }
    return {
      kind: kindName,
      role: kind ? t(`canvas.components.roles.${kind}`) : null,
      description: node.data.description?.trim() || null,
    }
  }

  return { componentName, flowName, hopText, stepDetails, componentIntro }
}

export type FlowNames = ReturnType<typeof flowNamesOf>

const NO_NODES: readonly CanvasNode[] = []

export function useFlowNames(nodes: readonly CanvasNode[] | undefined): FlowNames {
  const t = useTranslations() as unknown as RawTranslate
  return useMemo(() => flowNamesOf(t, nodes ?? NO_NODES), [t, nodes])
}
