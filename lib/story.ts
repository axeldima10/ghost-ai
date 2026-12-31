import type { CanvasFlow } from "@/lib/canvas-flows"
import type { EdgeFlow } from "@/types/canvas"
import { STEP_PAUSE_MS, stepDurationMs, STEP_TRAVEL_MS, type StepMotion } from "@/lib/flow-timing"

/**
 * What a video tells (spec 47c), independent of how it is drawn: a story
 * (the scenarios of one imported template, one chapter each), a lesson, or
 * one request path. Each step says what is shown, what appears, which
 * connections carry a packet and for how long. Pure: built from a snapshot
 * on the page and in `canvas:check`, and read by the frame renderer.
 */

export type StoryKind = "story" | "lesson" | "path"

/** A packet on one connection, during a step. */
export interface StoryPacket extends StepMotion {
  edgeId: string
  /** Two packets for replication. */
  packets: 1 | 2
  /** A hollow packet for async and stream. */
  hollow: boolean
  /** The answer travels back on its request's connection (spec 49). */
  response?: true
}

export interface StoryStep {
  /** 0-based chapter (always 0 for a lesson or a request path). */
  chapter: number
  /** Duration at 1×, in ms. */
  durationMs: number
  /** Nodes (components, notes, zones) and connections shown during the step. */
  shown: string[]
  /** Those that appear at this step (they fade in). */
  fresh: string[]
  /** Components the current hop links (a story); the others are a little faded. */
  lit: string[]
  /** Connections lit in the accent, with their packets. */
  active: StoryPacket[]
  /**
   * Packets travel the active connections one after the other and start
   * again (a lesson's route); otherwise one hop, travelled once.
   */
  loop: boolean
}

export interface StoryChapter {
  /** The scenario or request path (stories and paths). */
  flowId: string | null
  /** Index of the chapter's first step. */
  first: number
  steps: number
}

export interface Story {
  kind: StoryKind
  chapters: StoryChapter[]
  steps: StoryStep[]
}

/** Lesson steps last 230 ms a word, from 4 s to 10 s (at 1×). */
export const LESSON_MS_PER_WORD = 230
export const LESSON_MIN_MS = 4000
export const LESSON_MAX_MS = 10_000

export function lessonReadMs(words: number): number {
  return Math.min(Math.max(words * LESSON_MS_PER_WORD, LESSON_MIN_MS), LESSON_MAX_MS)
}

/** Words in a text, for the reading time. */
export function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length
}

/** A connection's look in the video: how many packets, hollow or not. */
export function packetLook(flow: EdgeFlow | undefined): Pick<StoryPacket, "packets" | "hollow"> {
  return {
    packets: flow === "replication" ? 2 : 1,
    hollow: flow === "async" || flow === "stream",
  }
}

/** Zones holding the given nodes, at any depth. */
function zonesAround(parentOf: ReadonlyMap<string, string | undefined>, ids: Iterable<string>): Set<string> {
  const zones = new Set<string>()
  for (const id of ids) {
    let parent = parentOf.get(id)
    while (parent && !zones.has(parent)) {
      zones.add(parent)
      parent = parentOf.get(parent)
    }
  }
  return zones
}

/**
 * A story or a request path: each flow is a chapter, in order. What a
 * chapter reached stays shown in the next one (the same person, the same
 * system); a component's zones appear with it.
 */
export function storyFromFlows(
  kind: "story" | "path",
  flows: readonly CanvasFlow[],
  parentOf: ReadonlyMap<string, string | undefined>,
): Story {
  const chapters: StoryChapter[] = []
  const steps: StoryStep[] = []
  const shown = new Set<string>()
  flows.forEach((flow, chapter) => {
    chapters.push({ flowId: flow.id, first: steps.length, steps: flow.steps.length })
    flow.steps.forEach((step, index) => {
      const before = new Set(shown)
      const reached = index === 0 ? [flow.entryId, step.source, step.target] : [step.source, step.target]
      for (const id of reached) shown.add(id)
      for (const zone of zonesAround(parentOf, reached)) shown.add(zone)
      shown.add(step.edgeId)
      steps.push({
        chapter,
        durationMs: stepDurationMs(step),
        shown: [...shown],
        fresh: [...shown].filter((id) => !before.has(id)),
        lit: [step.source, step.target],
        active: [
          {
            edgeId: step.edgeId,
            reversed: step.reversed,
            twoWay: step.twoWay,
            readMs: step.readMs,
            ...packetLook(step.flow),
            ...(step.back && { response: true }),
          },
        ],
        loop: false,
      })
    })
  })
  return { kind, chapters, steps }
}

/** What a lesson needs here (a `ResolvedLesson` fits). */
export interface StoryLesson {
  steps: readonly { nodes: readonly string[]; edges: readonly string[]; path: readonly string[] }[]
}

/**
 * A lesson as a story: one chapter, its steps in order, each lasting its
 * reading time (`readMs`, one per step). The step's route is lit, with a
 * packet travelling it again and again.
 */
export function storyFromLesson(
  lesson: StoryLesson,
  readMs: readonly number[],
  flowOf: (edgeId: string) => EdgeFlow | undefined,
): Story {
  const shown = new Set<string>()
  const steps = lesson.steps.map((step, index): StoryStep => {
    const added = [...step.nodes, ...step.edges].filter((id) => !shown.has(id))
    for (const id of added) shown.add(id)
    return {
      chapter: 0,
      durationMs: readMs[index] ?? LESSON_MIN_MS,
      shown: [...shown],
      fresh: added,
      lit: [],
      active: step.path
        .filter((id) => shown.has(id))
        .map((edgeId) => ({ edgeId, reversed: false, twoWay: false, ...packetLook(flowOf(edgeId)) })),
      loop: true,
    }
  })
  return { kind: "lesson", chapters: [{ flowId: null, first: 0, steps: steps.length }], steps }
}

/** One lap of a looping route: each connection in turn, then a rest. */
export function loopPeriodMs(step: Pick<StoryStep, "active">): number {
  return step.active.length * STEP_TRAVEL_MS + STEP_PAUSE_MS
}

/** Seconds of the title and end cards (never sped up) and between chapters. */
export const STORY_TITLE_SECONDS = 3
export const STORY_END_SECONDS = 4
export const STORY_INTERLUDE_SECONDS = 1.8
/** The title fades into the first step. */
export const TITLE_FADE_SECONDS = 0.5

export interface TimeSpan {
  start: number
  end: number
}

/** Where each part of the video sits, in seconds. */
export interface StoryTimeline {
  title: TimeSpan
  /** One per kept step. */
  steps: TimeSpan[]
  /** Before the first step of each later chapter that is kept. */
  interludes: (TimeSpan & { chapter: number })[]
  end: TimeSpan
  /** Steps dropped to stay within the format's longest duration. */
  cut: number
  total: number
}

/**
 * The video's timeline: the 3 s title, each step at the chosen speed with
 * a 1.8 s card before each later chapter, then the 4 s end card. Steps
 * that would run past `maxSeconds` are cut (at least one is kept).
 */
export function storyTimeline(
  story: { steps: readonly Pick<StoryStep, "chapter" | "durationMs">[] },
  speed: number,
  maxSeconds: number,
): StoryTimeline {
  const steps: TimeSpan[] = []
  const interludes: StoryTimeline["interludes"] = []
  let time = STORY_TITLE_SECONDS
  for (const [index, step] of story.steps.entries()) {
    const newChapter = index > 0 && step.chapter !== story.steps[index - 1].chapter
    const pause = newChapter ? STORY_INTERLUDE_SECONDS : 0
    const end = time + pause + step.durationMs / 1000 / speed
    if (steps.length > 0 && end + STORY_END_SECONDS > maxSeconds) break
    if (newChapter) interludes.push({ chapter: step.chapter, start: time, end: time + pause })
    steps.push({ start: time + pause, end })
    time = end
  }
  return {
    title: { start: 0, end: STORY_TITLE_SECONDS },
    steps,
    interludes,
    end: { start: time, end: time + STORY_END_SECONDS },
    cut: story.steps.length - steps.length,
    total: time + STORY_END_SECONDS,
  }
}

/** What can be exported (spec 47c): a story, a lesson or a request path. */
export type ExportSource<Lesson> =
  | { id: string; kind: "story"; messageKey: string; flows: CanvasFlow[] }
  | { id: string; kind: "lesson"; lesson: Lesson }
  | { id: string; kind: "path"; flow: CanvasFlow }

/** The export ID of what a played flow belongs to: its story, or the path itself. */
export function exportIdOfFlow(flow: Pick<CanvasFlow, "id" | "scenario">): string {
  return flow.scenario ? `story:${flow.id.slice(0, flow.id.lastIndexOf(":"))}` : `flow:${flow.id}`
}

/**
 * Everything the canvas can export, stories first (one per imported
 * template with scenarios, its scenarios as chapters in order), then the
 * lessons, then the request paths that are not scenarios.
 */
export function exportSources<Lesson extends { key: string }>(
  flows: readonly CanvasFlow[],
  lessons: readonly Lesson[],
): ExportSource<Lesson>[] {
  const stories = new Map<string, { id: string; kind: "story"; messageKey: string; flows: CanvasFlow[] }>()
  const paths: ExportSource<Lesson>[] = []
  for (const flow of flows) {
    const id = exportIdOfFlow(flow)
    if (!flow.scenario) {
      paths.push({ id, kind: "path", flow })
      continue
    }
    const story = stories.get(id) ?? { id, kind: "story" as const, messageKey: flow.scenario.messageKey, flows: [] }
    story.flows.push(flow)
    stories.set(id, story)
  }
  return [
    ...stories.values(),
    ...lessons.map((lesson) => ({ id: `lesson:${lesson.key}`, kind: "lesson" as const, lesson })),
    ...paths,
  ]
}
