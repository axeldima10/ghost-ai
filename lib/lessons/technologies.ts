import type { CanvasFlow, FlowStep } from "@/lib/canvas-flows"
import { CANVAS_TEMPLATES, templateOf, templateTechnologies } from "@/lib/starter-templates"
import { dialectOf, dialectVariant, type DialectText } from "@/lib/starter-templates/stacks"
import { technologyName } from "@/lib/technologies"

/**
 * Stories and lessons follow the technologies on the canvas (spec 51): they
 * are read when played, so changing a component's technology in the
 * properties panel changes the next playback. Nothing is stored. A missing
 * component or technology falls back to the template's recommended stack.
 */

/** What reading a technology needs from a canvas node. */
export interface TechnologyNode {
  id: string
  data: object
}

type NodeLookup = (id: string) => TechnologyNode | undefined

function techOf(node: TechnologyNode | undefined): string | undefined {
  const tech = (node?.data as { tech?: unknown } | undefined)?.tech
  return typeof tech === "string" && tech.trim() ? tech : undefined
}

/**
 * The product name of each component of an imported template, by local ID:
 * the arguments of the lesson texts ("asks {urlCache} first").
 */
export function lessonTechnologies(
  templateId: string,
  importPrefix: string,
  nodeOf: NodeLookup,
): Record<string, string> {
  const template = templateOf(templateId)
  if (!template) return {}
  const names = templateTechnologies(template)
  for (const local of Object.keys(names)) {
    const current = techOf(nodeOf(`${importPrefix}-${local}`))
    if (current) names[local] = technologyName(current)
  }
  return names
}

/** A scenario hop's message: plain, or one variant per store dialect. */
export type HopMessage = string | DialectText

/** The message of a hop in the dialect of the store it talks to now. */
export function hopMessage(
  message: HopMessage,
  flow: Pick<CanvasFlow, "scenario">,
  step: Pick<FlowStep, "source" | "target">,
  nodeOf: NodeLookup,
): string {
  if (typeof message === "string") return message
  const { scenario } = flow
  const template = CANVAS_TEMPLATES.find((item) => item.messageKey === scenario?.messageKey)
  const recommended = (id: string) =>
    techOf(template?.nodes.find((node) => node.id === scenario?.locals[id]))
  const current =
    dialectOf(techOf(nodeOf(step.target))) ?? dialectOf(techOf(nodeOf(step.source)))
  const fallback = dialectOf(recommended(step.target)) ?? dialectOf(recommended(step.source))
  return dialectVariant(message, current, fallback)
}
