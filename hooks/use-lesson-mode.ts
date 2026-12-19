"use client"

import { useCallback, useMemo } from "react"

import { useTranslations } from "next-intl"

import {
  learnedAt,
  lessonTechnologies,
  metricAt,
  type LearnBullet,
  type LessonTag,
  type ResolvedLesson,
  type ResolvedLessonStep,
  type TechnologyNode,
} from "@/lib/lessons"

/**
 * Lesson texts (spec 47a). Lesson keys are data in `lib/lessons`, not
 * literals next-intl can type-check; `npm run canvas:check` checks that
 * every one exists in both languages.
 */

export interface LessonStepText {
  name: string
  title: string
  tag: LessonTag
  /** Paragraphs. */
  body: string[]
  keyIdea: string | null
  watchOut: string | null
  card: { title: string; lines: string[] } | null
}

export interface LessonMetricView {
  id: string
  label: string
  /** "—" before the first value. */
  value: string
  /** The value before this step, when this step changed it. */
  previous: string | null
  changed: boolean
}

export interface LessonLearnView {
  bullet: LearnBullet
  text: string
  done: boolean
}

export type Translate = ((key: string, values?: Record<string, string | number>) => string) & {
  /** The message as written, without ICU formatting (cards hold code with braces). */
  raw: (key: string) => unknown
}

/** Everything the lesson panel, metrics and rail read, for one lesson. */
export function useLessonTexts(lesson: ResolvedLesson, nodes: readonly TechnologyNode[]) {
  const translations = useTranslations()
  const t = translations as unknown as Translate
  return useMemo(() => lessonTextsOf(t, lesson, nodes), [t, lesson, nodes])
}

/**
 * The same texts outside a component (the video export reads any lesson
 * of the canvas, spec 47c). `t` is the root translator; `nodes` is the
 * canvas, whose technologies the texts name (spec 51).
 */
export function lessonTextsOf(
  t: Translate,
  lesson: ResolvedLesson,
  nodes: readonly TechnologyNode[],
) {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const products = lessonTechnologies(lesson.def.templateId, lesson.key, (id) => byId.get(id))
  const base = `lessons.${lesson.def.messageKey}`
  const templateBase = `editor.templates.items.${lesson.def.messageKey}`

  const stepText = (step: ResolvedLessonStep): LessonStepText => {
    const def = step.def
    if (!def) {
      return {
        name: t("lesson.additions.name"),
        title: t("lesson.additions.title"),
        tag: step.tag,
        body: [t("lesson.additions.body")],
        keyIdea: null,
        watchOut: null,
        card: null,
      }
    }
    const key = `${base}.steps.${def.id}`
    return {
      name: t(`${key}.name`),
      title: t(`${key}.title`, products),
      tag: def.tag,
      body: t(`${key}.body`, products).split("\n\n"),
      keyIdea: def.keyIdea ? t(`${key}.keyIdea`, products) : null,
      watchOut: def.watchOut ? t(`${key}.watchOut`, products) : null,
      card: def.card ? { title: t(`${key}.cardTitle`, products), lines: String(t.raw(`${key}.card`)).split("\n") } : null,
    }
  }

  const templateName = t(`${templateBase}.name`)
  const lessonName =
    lesson.ofTemplate > 1 ? t("lesson.ordinal", { name: templateName, number: lesson.ordinal }) : templateName

  const metricsAt = (stepIndex: number): LessonMetricView[] =>
    lesson.def.metrics.map((id) => {
      const at = metricAt(lesson, stepIndex, id)
      return {
        id,
        label: t(`${base}.metrics.${id}`),
        value: at.stepId ? String(t.raw(`${base}.steps.${at.stepId}.metrics.${id}`)) : "—",
        previous: at.previousStepId ? String(t.raw(`${base}.steps.${at.previousStepId}.metrics.${id}`)) : null,
        changed: at.changed,
      }
    })

  const learnAt = (stepIndex: number): LessonLearnView[] => {
    const done = learnedAt(lesson, stepIndex)
    return ([1, 2, 3] as const).map((bullet) => ({
      bullet,
      text: t(`${templateBase}.learn${bullet}`),
      done: done.has(bullet),
    }))
  }

  return { stepText, lessonName, metricsAt, learnAt }
}

/** A lesson's display name, for pickers ("URL shortener (2)"). */
export function useLessonNames() {
  const translations = useTranslations()
  const t = translations as unknown as Translate
  return useCallback(
    (lesson: ResolvedLesson) => {
      const name = t(`editor.templates.items.${lesson.def.messageKey}.name`)
      return lesson.ofTemplate > 1 ? t("lesson.ordinal", { name, number: lesson.ordinal }) : name
    },
    [t],
  )
}
