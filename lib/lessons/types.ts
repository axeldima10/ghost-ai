import type { TemplateMessageKey } from "@/lib/starter-templates/types"

/**
 * Lessons (spec 47a): a diagram built in front of the reader, one decision
 * at a time. The structure lives here; every text lives in the messages
 * under `lessons.<messageKey>`:
 *
 * - `metrics.<metricId>`: a metric's label
 * - `steps.<stepId>.name`: the short name on the step rail
 * - `steps.<stepId>.title` and `.body` (paragraphs separated by a blank line)
 * - `steps.<stepId>.keyIdea` / `.watchOut` when the step has them
 * - `steps.<stepId>.cardTitle` / `.card` (lines separated by "\n") when the
 *   step has a card
 * - `steps.<stepId>.metrics.<metricId>` for each metric the step changes
 */

/** What a step is about, shown as a small label. */
export const LESSON_TAGS = ["brief", "problem", "solution", "tradeoff", "recap"] as const

export type LessonTag = (typeof LESSON_TAGS)[number]

/** Lessons have between these many steps (the recap included). */
export const MIN_LESSON_STEPS = 6
export const MAX_LESSON_STEPS = 14

/** Lessons have between these many metrics. */
export const MIN_LESSON_METRICS = 2
export const MAX_LESSON_METRICS = 4

/** A card shows at most this many lines. */
export const MAX_CARD_LINES = 5

/** A "What you'll learn" bullet of the template (`learn1`–`learn3`). */
export type LearnBullet = 1 | 2 | 3

export interface LessonStepDef {
  /** Unique in the lesson; also the message key of its texts. */
  id: string
  tag: LessonTag
  /**
   * Template-local IDs (components, zones, notes) that appear at this step.
   * Every element of the template appears in exactly one step.
   */
  adds: readonly string[]
  /**
   * Connections (`"source->target"`, template-local) explained at this step.
   * Other connections appear as soon as both their ends are shown.
   */
  connections?: readonly string[]
  /** Connections a packet travels along at this step, in order. */
  path?: readonly string[]
  /** The step has a card (`cardTitle`, `card`). */
  card?: boolean
  /** Metrics whose value changes at this step. */
  metrics?: readonly string[]
  /** The step has a key idea box. */
  keyIdea?: boolean
  /** The step has a watch-out box. */
  watchOut?: boolean
  /** "What you'll learn" bullets this step covers (ticked from here on). */
  learns?: readonly LearnBullet[]
}

export interface LessonDef {
  /** The template the lesson teaches (spec 42). */
  templateId: string
  messageKey: TemplateMessageKey
  /** Metric IDs, in display order. */
  metrics: readonly string[]
  /** Steps in order; the first is a `brief`, the last a `recap`. */
  steps: readonly LessonStepDef[]
}

/** Hops in a scenario (spec 47b). */
export const MIN_SCENARIO_HOPS = 4
export const MAX_SCENARIO_HOPS = 16

/** Extra rest after each scenario hop, at 1×, so its texts can be read. */
export const SCENARIO_READ_MS = 2000

/** One hop of a concrete request: a template connection, forward or back. */
export interface ScenarioHopDef {
  /** Local connection ID, `source->target`. */
  edge: string
  /** The response: travels from the connection's target to its source. */
  back?: boolean
}

/** A concrete request through a template (texts under `scenarios.<messageKey>.<id>`). */
export interface ScenarioDef {
  id: string
  hops: readonly ScenarioHopDef[]
}

export interface TemplateScenarios {
  templateId: string
  messageKey: TemplateMessageKey
  scenarios: readonly ScenarioDef[]
}
