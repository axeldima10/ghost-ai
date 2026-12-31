import type { LessonTag } from "@/lib/lessons/types"

/**
 * Every text of a video (specs 47c, 49), ready to show: nothing here is
 * translated. Built by `hooks/use-video-stories.ts`.
 */

export interface TitleTexts {
  brand: string
  kicker: string
  /** A short line before the name ("How it works:"), or null. */
  lead: string | null
  name: string
  description: string | null
  footer: string
  /** The glass card: numbered items (chapters, or what you'll learn). */
  card: { heading: string; items: { number: string; title: string; detail: string | null }[] } | null
}

export interface CaptionTexts {
  /** "3". */
  number: string
  /** "of 8". */
  of: string
  route: string
  /** "← response" on the way back, else null. */
  response: string | null
  /** What travels, in mono; or null for a computed flow. */
  message: string | null
  text: string
  /** A computed flow's protocol and notes, in mono. */
  details: string | null
}

export interface RoleTexts {
  heading: string
  body: string
}

/** A role callout next to a component reached for the first time (spec 47b). */
export interface StepRole extends RoleTexts {
  id: string
}

export interface MetricTexts {
  label: string
  value: string
  previous: string | null
  changed: boolean
}

export interface LessonPanelTexts {
  counter: string
  tag: { label: string; tone: LessonTag }
  title: string
  body: string[]
  keyIdea: { label: string; text: string } | null
  watchOut: { label: string; text: string } | null
  card: { title: string; lines: string[] } | null
}

export interface EndTexts {
  brand: string
  chip: string
  heading: string
  bullets: string[]
  /** What was cut for time, or null. */
  note: string | null
  footer: string
}

/** The texts of one step of the video. */
export type StepTexts =
  | { kind: "hop"; caption: CaptionTexts | null; roles: StepRole[] }
  | { kind: "lesson"; panel: LessonPanelTexts; metrics: MetricTexts[] }

export interface InterludeTexts {
  kicker: string
  name: string
}

export interface StoryVideoTexts {
  title: (minutes: number) => TitleTexts
  /** Top left of the steps: the project, or "Lesson · name". */
  header: string
  /** The brand shown on the title and end cards. */
  brand: string
  /** The chapter chips ("01 · Bob shortens a link"); none for one chapter. */
  chapters: string[]
  /** The card between chapters. */
  interlude: (chapter: number) => InterludeTexts
  /** One per step of the story. */
  steps: StepTexts[]
  end: (cut: number) => EndTexts
}
