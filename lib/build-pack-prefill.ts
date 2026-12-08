import {
  BUILD_PACK_QUESTIONS,
  DEFAULT_BUILD_PACK_LAYOUT,
  MAX_BUILD_PACK_ANSWER_LENGTH,
  type BuildPackAnswers,
} from "@/lib/build-pack-input"
import { isComponentNode, isNoteNode } from "@/lib/canvas-nodes"
import { technologyName } from "@/lib/technologies"
import type { CanvasNode } from "@/types/canvas"

// Prefilling the build pack questionnaire (spec 46): from the canvas and the
// chat first, then from the project's last pack's answers. Pure, so the
// client and `npm run pack:check` share it.

export interface BuildPackPrefillSource {
  projectName: string
  /** The first prompt of the room's AI chat, if any. */
  firstPrompt: string | null
  nodes: readonly CanvasNode[]
}

/** A note stating assumptions, as the design agent writes them (spec 41). */
const ASSUMED_NOTE = /^\s*(?:assumed|hypoth[eè]ses?)\s*:/i

function cut(text: string): string {
  const trimmed = text.trim()
  return trimmed.length > MAX_BUILD_PACK_ANSWER_LENGTH
    ? `${trimmed.slice(0, MAX_BUILD_PACK_ANSWER_LENGTH - 1).trimEnd()}…`
    : trimmed
}

/**
 * What the canvas and the chat already answer: the purpose (project name
 * and first chat prompt), users and scale (the "Assumed:" notes) and the
 * stack (the technologies on the canvas, each once).
 */
export function canvasPrefill(source: BuildPackPrefillSource): Omit<BuildPackAnswers, "layout"> {
  const name = source.projectName.trim()
  const prompt = source.firstPrompt?.replace(/\s+/g, " ").trim() ?? ""
  const purpose = cut([name, prompt].filter(Boolean).join(": "))

  const assumed = source.nodes
    .filter(isNoteNode)
    .map((note) => note.data.text.trim())
    .filter((text) => ASSUMED_NOTE.test(text))
  const users = cut(assumed.join("\n"))

  const technologies = [
    ...new Set(
      source.nodes
        .filter(isComponentNode)
        .map((node) => node.data.tech)
        .filter((tech): tech is string => Boolean(tech))
        .map(technologyName),
    ),
  ]
  const stack = cut(technologies.join(", "))

  return {
    ...(purpose ? { purpose } : {}),
    ...(users ? { users } : {}),
    ...(stack ? { stack } : {}),
  }
}

/**
 * The questionnaire's starting answers: the last pack's answers where it
 * gave one, otherwise what the canvas answers; the last pack's layout, or
 * split.
 */
export function prefillBuildPackAnswers(
  source: BuildPackPrefillSource,
  latest: BuildPackAnswers | null,
): BuildPackAnswers {
  const fromCanvas = canvasPrefill(source)
  const answers: BuildPackAnswers = { layout: latest?.layout ?? DEFAULT_BUILD_PACK_LAYOUT }
  for (const question of BUILD_PACK_QUESTIONS) {
    const value = latest?.[question] || fromCanvas[question]
    if (value) answers[question] = value
  }
  return answers
}
