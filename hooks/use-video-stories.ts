"use client"

import { useMemo } from "react"

import { useTranslations } from "next-intl"

import { flowNamesOf, type RawTranslate } from "@/hooks/use-flow-names"
import { lessonTextsOf } from "@/hooks/use-lesson-mode"
import type { CanvasFlow } from "@/lib/canvas-flows"
import { findLessons, type ResolvedLesson } from "@/lib/lessons"
import {
  exportSources,
  lessonReadMs,
  storyFromFlows,
  storyFromLesson,
  wordCount,
  type ExportSource,
  type Story,
} from "@/lib/story"
import { MAX_VIDEO_SECONDS, type VideoFormat } from "@/lib/video/formats"
import type { StepTexts, StoryVideoTexts } from "@/lib/video/texts"
import type { CanvasEdge, CanvasNode, NoteTone, ZoneKind } from "@/types/canvas"

/** What the canvas can export, with every text of each video (specs 47c, 49). */

export type VideoSource = ExportSource<ResolvedLesson>

export interface VideoStoriesInput {
  flows: readonly CanvasFlow[]
  nodes: readonly CanvasNode[]
  edges: readonly CanvasEdge[]
  projectName: string
}

const twoDigits = (value: number) => String(value).padStart(2, "0")

export function videoStoriesOf(t: RawTranslate, { flows, nodes, edges, projectName }: VideoStoriesInput) {
  const names = flowNamesOf(t, nodes)
  const sources: VideoSource[] = exportSources(flows, findLessons([...nodes], [...edges]))
  const own = (key: string, values?: Record<string, string | number>) => t(`exportAnimation.${key}`, values)
  const templateText = (messageKey: string, field: string) => t(`editor.templates.items.${messageKey}.${field}`)

  function nameOf(source: VideoSource): string {
    if (source.kind === "lesson") return lessonTextsOf(t, source.lesson, nodes).lessonName
    if (source.kind === "path") return names.flowName(source.flow)
    const name = templateText(source.messageKey, "name")
    const same = sources.filter((other) => other.kind === "story" && other.messageKey === source.messageKey)
    return same.length > 1 ? t("lesson.ordinal", { name, number: same.indexOf(source) + 1 }) : name
  }

  /** The hop steps' texts: the caption and the role callouts of what appears. */
  function hopTexts(story: Story, chapterFlows: readonly CanvasFlow[], caption: boolean): StepTexts[] {
    return chapterFlows.flatMap((flow, chapter) =>
      flow.steps.map((step, index): StepTexts => {
        const fresh = new Set(story.steps[story.chapters[chapter].first + index]?.fresh ?? [])
        const hop = names.hopText(flow, index)
        const reached = [step.source, step.target].filter((id, at, all) => all.indexOf(id) === at && fresh.has(id))
        const introduced =
          index === 0 && fresh.has(flow.entryId) && !reached.includes(flow.entryId) ? [flow.entryId, ...reached] : reached
        return {
          kind: "hop",
          caption: caption
            ? {
                number: String(step.number),
                of: own("video.of", { total: flow.steps.length }),
                route: t("play.caption.route", {
                  source: names.componentName(step.source),
                  target: names.componentName(step.target),
                }),
                response: step.back ? own("video.response") : null,
                message: hop?.message || null,
                text: hop?.explain ?? step.action,
                details: hop ? null : names.stepDetails(step) || null,
              }
            : null,
          roles: introduced.flatMap((id) => {
            const intro = names.componentIntro(id, flow)
            const body = intro?.role ?? intro?.description
            if (!intro || !body) return []
            const name = names.componentName(id)
            const heading = [
              id === flow.entryId && chapter === 0 ? t("play.caption.start") : t("play.caption.new"),
              name,
              ...(intro.kind && intro.kind !== name ? [intro.kind] : []),
            ].join(" · ")
            return [{ id, heading, body }]
          }),
        }
      }),
    )
  }

  /** The story to draw and its texts. */
  function storyOf(
    source: VideoSource,
    { format, caption }: { format: VideoFormat; caption: boolean },
  ): { story: Story; texts: StoryVideoTexts } {
    const parentOf = new Map(nodes.map((node) => [node.id, node.parentId]))
    const brand = t("common.appName")
    const footer = own("video.project", { name: projectName })
    const cutNote = (cut: number) => (cut > 0 ? own("cut", { seconds: MAX_VIDEO_SECONDS[format], count: cut }) : null)
    const endBase = {
      brand,
      chip: own("video.recap"),
      heading: own("video.seen"),
      footer: own("video.madeWith", { app: brand }),
    }
    const single = { chapters: [], interlude: () => ({ kicker: "", name: "" }) }

    if (source.kind === "lesson") {
      const { lesson } = source
      const lessonTexts = lessonTextsOf(t, lesson, nodes)
      const stepTexts = lesson.steps.map((step) => lessonTexts.stepText(step))
      const edgeFlow = new Map(edges.map((edge) => [edge.id, edge.data?.flow]))
      const story = storyFromLesson(
        lesson,
        stepTexts.map((text) =>
          lessonReadMs(wordCount([text.title, ...text.body, text.keyIdea ?? "", text.watchOut ?? ""].join(" "))),
        ),
        (id) => edgeFlow.get(id),
      )
      const learn = lessonTexts.learnAt(0).map((item) => item.text)
      return {
        story,
        texts: {
          ...single,
          brand,
          header: own("video.lessonHeader", { name: lessonTexts.lessonName }),
          title: () => ({
            brand,
            kicker: own("video.kicker.lesson", { count: lesson.steps.length }),
            lead: null,
            name: lessonTexts.lessonName,
            description: templateText(lesson.def.messageKey, "description"),
            footer,
            card: {
              heading: own("video.learn"),
              items: learn.map((title, index) => ({ number: twoDigits(index + 1), title, detail: null })),
            },
          }),
          steps: stepTexts.map((text, index) => ({
            kind: "lesson",
            panel: {
              counter: own("video.stepOf", { number: index + 1, total: lesson.steps.length }),
              tag: { label: t(`lesson.tags.${text.tag}`), tone: text.tag },
              title: text.title,
              body: text.body,
              keyIdea: text.keyIdea ? { label: t("lesson.keyIdea"), text: text.keyIdea } : null,
              watchOut: text.watchOut ? { label: t("lesson.watchOut"), text: text.watchOut } : null,
              card: text.card,
            },
            metrics: lessonTexts.metricsAt(index),
          })),
          end: (cut) => ({ ...endBase, bullets: learn, note: cutNote(cut) }),
        },
      }
    }

    const chapterFlows = source.kind === "story" ? source.flows : [source.flow]
    const story = storyFromFlows(source.kind, chapterFlows, parentOf)
    const steps = hopTexts(story, chapterFlows, caption)
    if (source.kind === "path") {
      const { flow } = source
      return {
        story,
        texts: {
          ...single,
          brand,
          header: projectName,
          title: () => ({
            brand,
            kicker: own("video.kicker.path", { count: flow.steps.length }),
            lead: null,
            name: names.flowName(flow),
            description: null,
            footer,
            card: null,
          }),
          steps,
          end: (cut) => ({
            ...endBase,
            bullets: [
              own("video.pathRecap", { count: flow.steps.length - cut, entry: names.componentName(flow.entryId) }),
              ...(flow.remaining > 0 ? [t("play.caption.more", { count: flow.remaining })] : []),
            ],
            note: cutNote(cut),
          }),
        },
      }
    }

    const { messageKey } = source
    const learn = ([1, 2, 3] as const).map((bullet) => templateText(messageKey, `learn${bullet}`))
    const chapterNames = chapterFlows.map((flow) => names.flowName(flow))
    return {
      story,
      texts: {
        brand,
        header: projectName,
        chapters:
          chapterNames.length > 1
            ? chapterNames.map((name, index) => own("video.chip", { number: twoDigits(index + 1), name }))
            : [],
        interlude: (chapter) => ({
          kicker: own("video.chapter", { number: chapter + 1, total: chapterFlows.length }),
          name: chapterNames[chapter] ?? "",
        }),
        title: (minutes) => ({
          brand,
          kicker: own("video.kicker.story", { minutes }),
          lead: own("video.lead"),
          name: nameOf(source),
          description: templateText(messageKey, "description"),
          footer,
          card: {
            heading: own("video.program"),
            items: chapterFlows.map((flow, index) => ({
              number: twoDigits(index + 1),
              title: chapterNames[index],
              detail: own("video.chapterSteps", { count: flow.steps.length }),
            })),
          },
        }),
        steps,
        end: (cut) => ({ ...endBase, bullets: learn, note: cutNote(cut) }),
      },
    }
  }

  return {
    sources,
    nameOf,
    storyOf,
    /** The names drawn on the diagram itself. */
    sceneNames: {
      component: names.componentName,
      zoneKind: (kind: ZoneKind) => t(`canvas.zone.kinds.${kind}`),
      noteTone: (tone: NoteTone) => t(`canvas.note.tones.${tone}`),
    },
  }
}

export type VideoStories = ReturnType<typeof videoStoriesOf>

export function useVideoStories({ flows, nodes, edges, projectName }: VideoStoriesInput): VideoStories {
  const t = useTranslations() as unknown as RawTranslate
  return useMemo(() => videoStoriesOf(t, { flows, nodes, edges, projectName }), [t, flows, nodes, edges, projectName])
}
