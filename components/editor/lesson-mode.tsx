"use client"

import { useEffect, useMemo, useRef, useState } from "react"

import { useReactFlow, useStore, ViewportPortal } from "@xyflow/react"
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Circle,
  Clapperboard,
  Lightbulb,
  RotateCcw,
  TriangleAlert,
  X,
} from "lucide-react"
import { useTranslations } from "next-intl"

import { dialogPrimaryAction } from "@/components/editor/editor-dialog"
import { fitViewToShown, PlayPacket, type PacketStep } from "@/components/editor/play-mode"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useLessonNames, useLessonTexts, type LessonStepText } from "@/hooks/use-lesson-mode"
import type { PlayMode } from "@/hooks/use-play-mode"
import { isEditableTarget, isOverlayOpen } from "@/hooks/useKeyboardShortcuts"
import { stepTravelMs } from "@/lib/flow-timing"
import { edgeArrowheadsOf } from "@/lib/edge-style"
import { lessonFrameAt, type LessonTag, type ResolvedLesson } from "@/lib/lessons"
import { cn } from "@/lib/utils"
import type { CanvasEdge, CanvasNode } from "@/types/canvas"

/** Before play starts; one value, so the texts are not rebuilt. */
const NO_NODES: readonly CanvasNode[] = []

/** Width of the lesson panel on md+ screens (`w-96`), in pixels. */
const PANEL_WIDTH = 384

/** Room the step card takes above what it describes, in screen pixels. */
const CARD_RESERVE = 170

const TAG_CLASSES: Record<LessonTag, string> = {
  brief: "bg-accent-dim text-brand-ink",
  problem: "bg-error-soft text-error",
  solution: "bg-success-soft text-success",
  tradeoff: "bg-warning-soft text-warning",
  recap: "bg-accent-dim text-brand-ink",
}

/**
 * Lesson mode (spec 47a): the diagram builds in front of the reader, one
 * decision at a time. A panel on the right tells the step (tag, title,
 * explanation, key idea, watch-out, what you'll learn), metrics at the top
 * left show how the numbers move, a rail at the bottom lists the steps, a
 * card sits above what was just added, and a packet travels the step's new
 * route. No autoplay: → / ← move, Home / End jump, R replays, Escape exits.
 */
export function LessonMode({
  play,
  onExit,
  onExport,
}: {
  play: PlayMode
  onExit: () => void
  /** Opens the animated export on this lesson (spec 47c). */
  onExport: () => void
}) {
  const lesson = play.lesson as ResolvedLesson
  return <LessonOverlay key={lesson.key} play={play} lesson={lesson} onExit={onExit} onExport={onExport} />
}

function LessonOverlay({
  play,
  lesson,
  onExit,
  onExport,
}: {
  play: PlayMode
  lesson: ResolvedLesson
  onExit: () => void
  onExport: () => void
}) {
  const t = useTranslations("lesson")
  const reactFlow = useReactFlow<CanvasNode, CanvasEdge>()
  const texts = useLessonTexts(lesson, play.session?.nodes ?? NO_NODES)
  const { stepIndex, reducedMotion, replayCount } = play
  const total = lesson.steps.length
  const step = lesson.steps[stepIndex] ?? lesson.steps[0]
  const text = texts.stepText(step)
  const nextText = stepIndex < total - 1 ? texts.stepText(lesson.steps[stepIndex + 1]) : null
  const metrics = texts.metricsAt(stepIndex)
  const learn = texts.learnAt(stepIndex)
  const frame = useMemo(() => lessonFrameAt(lesson, stepIndex), [lesson, stepIndex])
  const nextButtonRef = useRef<HTMLButtonElement>(null)
  const [isExpanded, setIsExpanded] = useState(false)
  const isNarrow = useIsNarrow()

  // Keyboard users land on Next.
  useEffect(() => {
    nextButtonRef.current?.focus()
  }, [])

  // Keys while the lesson plays.
  const latest = useRef({ play, onExit, total })
  useEffect(() => {
    latest.current = { play, onExit, total }
  })
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || isEditableTarget(event.target) || isOverlayOpen()) return
      if (event.altKey || event.metaKey || event.ctrlKey) return
      const { play: current, onExit: exit, total: count } = latest.current
      const actions: Record<string, () => void> = {
        ArrowRight: current.next,
        ArrowLeft: current.previous,
        Home: () => current.goToStep(0),
        End: () => current.goToStep(count - 1),
        Escape: exit,
        r: current.replay,
        R: current.replay,
      }
      const action = actions[event.key]
      if (!action) return
      event.preventDefault()
      event.stopPropagation()
      action()
    }
    window.addEventListener("keydown", handleKeyDown, true)
    return () => window.removeEventListener("keydown", handleKeyDown, true)
  }, [])

  // The view grows with the diagram: fit what is shown, clear of the panels.
  const hasCard = text.card !== null
  useEffect(() => {
    const surface = document.querySelector<HTMLElement>(".react-flow")
    const height = surface?.getBoundingClientRect().height ?? 800
    const margin = isNarrow
      ? { top: 76 + (hasCard ? CARD_RESERVE : 0), right: 16, bottom: height * 0.45 + 24, left: 16 }
      : {
          top: 76 + 84 + (hasCard ? CARD_RESERVE : 0),
          right: PANEL_WIDTH + 40,
          bottom: 120,
          left: 32,
        }
    fitViewToShown(reactFlow, frame.shown, margin, reducedMotion)
  }, [frame, hasCard, isNarrow, reactFlow, reducedMotion, replayCount])

  const announcement = t("announce", { number: stepIndex + 1, total, title: text.title })

  return (
    <>
      <ViewportPortal>
        {text.card ? (
          <LessonCard
            key={`card-${step.id}-${replayCount}`}
            card={text.card}
            anchorIds={frame.fresh.size > 0 ? frame.fresh : frame.shown}
          />
        ) : null}
        {!reducedMotion && step.path.length > 0 ? (
          <LessonPacket key={`packet-${step.id}-${replayCount}`} path={step.path} edges={play.session?.edges ?? []} />
        ) : null}
      </ViewportPortal>
      <MetricsStrip metrics={metrics} label={t("metrics")} wasLabel={(value) => t("was", { value })} />
      <aside
        role="region"
        aria-label={t("label")}
        data-export-ignore
        className={cn(
          "glass island-enter absolute z-40 flex flex-col overflow-hidden rounded-2xl",
          "md:top-[4.5rem] md:right-3 md:bottom-3 md:w-96",
          "max-md:inset-x-3 max-md:bottom-3",
          isExpanded ? "max-md:max-h-[80dvh]" : "max-md:max-h-[45dvh]",
        )}
      >
        <LessonHeader play={play} name={texts.lessonName} onExit={onExit} onExport={onExport} />
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3">
          <LessonStepBody
            key={step.id}
            text={text}
            number={stepIndex + 1}
            total={total}
          />
          <section className="mt-5 border-t border-surface-border pt-3">
            <h3 className="kicker text-copy-muted">{t("learn")}</h3>
            <ul className="mt-2 flex flex-col gap-1.5">
              {learn.map((item) => (
                <li key={item.bullet} className="flex items-start gap-2 text-xs">
                  {item.done ? (
                    <Check aria-hidden className="mt-0.5 size-3.5 shrink-0 text-success" />
                  ) : (
                    <Circle aria-hidden className="mt-0.5 size-3.5 shrink-0 text-copy-faint" />
                  )}
                  <span className={item.done ? "text-copy-primary" : "text-copy-muted"}>
                    {item.text}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
        <div className="flex flex-col gap-2 border-t border-surface-border p-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={play.previous}
              disabled={stepIndex === 0}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-surface-border px-3 text-sm font-medium text-copy-secondary outline-none transition-colors hover:bg-subtle hover:text-copy-primary focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-40"
            >
              <ArrowLeft className="size-4" />
              {t("back")}
            </button>
            <button
              ref={nextButtonRef}
              type="button"
              onClick={nextText ? play.next : onExit}
              className={cn(
                "inline-flex h-9 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                dialogPrimaryAction,
              )}
            >
              <span className="truncate">
                {nextText ? t("next", { title: nextText.name }) : t("finish")}
              </span>
              {nextText ? <ArrowRight className="size-4 shrink-0" /> : null}
            </button>
            <button
              type="button"
              aria-label={isExpanded ? t("collapse") : t("expand")}
              aria-expanded={isExpanded}
              onClick={() => setIsExpanded((value) => !value)}
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl text-copy-secondary outline-none hover:bg-subtle focus-visible:ring-3 focus-visible:ring-ring/50 md:hidden"
            >
              {isExpanded ? <ChevronDown className="size-4" /> : <ChevronUp className="size-4" />}
            </button>
          </div>
          <p className="text-center text-[11px] text-copy-muted max-md:hidden">{t("keys")}</p>
        </div>
        <p aria-live="polite" className="sr-only">
          {announcement}
        </p>
      </aside>
      <StepRail play={play} lesson={lesson} stepName={(index) => texts.stepText(lesson.steps[index]).name} />
    </>
  )
}

/** Whether the screen is below `md` (the panel becomes a bottom sheet). */
function useIsNarrow(): boolean {
  const [isNarrow, setIsNarrow] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches,
  )
  useEffect(() => {
    const query = window.matchMedia("(max-width: 767px)")
    const onChange = () => setIsNarrow(query.matches)
    query.addEventListener("change", onChange)
    return () => query.removeEventListener("change", onChange)
  }, [])
  return isNarrow
}

function LessonHeader({
  play,
  name,
  onExit,
  onExport,
}: {
  play: PlayMode
  name: string
  onExit: () => void
  onExport: () => void
}) {
  const t = useTranslations("lesson")
  const lessonName = useLessonNames()
  const lessons = play.session?.lessons ?? []
  return (
    <div className="flex items-center gap-1 px-3 pt-3 pb-2">
      {lessons.length > 1 ? (
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={t("picker", { name })}
            className="inline-flex h-8 min-w-0 items-center gap-1 rounded-lg px-2 text-xs font-medium text-copy-secondary outline-none hover:bg-subtle hover:text-copy-primary focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <span className="truncate">{name}</span>
            <ChevronDown className="size-3.5 shrink-0" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="start"
            sideOffset={6}
            className="glass-strong bg-glass-strong w-auto min-w-48 rounded-xl p-1 shadow-glass ring-0"
          >
            <DropdownMenuRadioGroup
              value={String(play.lessonIndex)}
              onValueChange={(value) => play.selectLesson(Number(value))}
            >
              {lessons.map((item, index) => (
                <DropdownMenuRadioItem key={item.key} value={String(index)} className="rounded-lg px-2 py-1.5">
                  {lessonName(item)}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <span className="min-w-0 truncate px-2 text-xs font-medium text-copy-secondary">{name}</span>
      )}
      <span className="ml-auto" />
      <button
        type="button"
        aria-label={t("replay")}
        title={t("replay")}
        onClick={play.replay}
        className="inline-flex size-8 items-center justify-center rounded-lg text-copy-secondary outline-none hover:bg-subtle hover:text-copy-primary focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <RotateCcw className="size-4" />
      </button>
      <button
        type="button"
        aria-label={t("exportVideo")}
        title={t("exportVideo")}
        onClick={onExport}
        className="inline-flex size-8 items-center justify-center rounded-lg text-copy-secondary outline-none hover:bg-subtle hover:text-copy-primary focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Clapperboard className="size-4" />
      </button>
      <button
        type="button"
        onClick={onExit}
        className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-copy-secondary outline-none hover:bg-subtle hover:text-copy-primary focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <X className="size-4" />
        {t("exit")}
      </button>
    </div>
  )
}

function LessonStepBody({
  text,
  number,
  total,
}: {
  text: LessonStepText
  number: number
  total: number
}) {
  const t = useTranslations("lesson")
  return (
    <div className="fade-in">
      <div className="flex items-center gap-2">
        <span className="kicker tabular text-copy-muted">{t("step", { number, total })}</span>
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase",
            TAG_CLASSES[text.tag],
          )}
        >
          {t(`tags.${text.tag}`)}
        </span>
      </div>
      <h2 className="mt-2 text-lg leading-snug font-semibold text-balance text-copy-primary">
        {text.title}
      </h2>
      <div className="mt-2 flex flex-col gap-2 text-sm leading-relaxed text-copy-secondary">
        {text.body.map((paragraph, index) => (
          <p key={index}>{paragraph}</p>
        ))}
      </div>
      {text.keyIdea ? (
        <div className="mt-3 flex gap-2.5 rounded-xl bg-accent-dim px-3 py-2.5">
          <Lightbulb aria-hidden className="mt-0.5 size-4 shrink-0 text-brand-ink" />
          <div>
            <p className="kicker text-brand-ink">{t("keyIdea")}</p>
            <p className="text-sm text-copy-primary">{text.keyIdea}</p>
          </div>
        </div>
      ) : null}
      {text.watchOut ? (
        <div className="mt-3 flex gap-2.5 rounded-xl bg-warning-soft px-3 py-2.5">
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
          <div>
            <p className="kicker text-warning">{t("watchOut")}</p>
            <p className="text-sm text-copy-primary">{text.watchOut}</p>
          </div>
        </div>
      ) : null}
    </div>
  )
}

/** The lesson's numbers, top left: a tile per metric. */
function MetricsStrip({
  metrics,
  label,
  wasLabel,
}: {
  metrics: ReturnType<ReturnType<typeof useLessonTexts>["metricsAt"]>
  label: string
  wasLabel: (value: string) => string
}) {
  return (
    <section
      aria-label={label}
      data-export-ignore
      className="island-enter pointer-events-none absolute top-[4.25rem] left-2 z-30 flex max-w-[calc(100%-1rem)] gap-2 overflow-x-auto p-1 md:max-w-[calc(100%-25.5rem)]"
    >
      {metrics.map((metric) => (
        <div
          key={metric.id}
          className={cn(
            "glass min-w-36 shrink-0 rounded-xl px-3 py-2 transition-shadow",
            metric.changed && "ring-2 ring-brand/60",
          )}
        >
          <p className="truncate text-[10px] font-semibold tracking-wide text-copy-muted uppercase">
            {metric.label}
          </p>
          <p className="flex items-baseline gap-2 text-sm font-semibold text-copy-primary tabular">
            <span key={metric.value} className={metric.changed ? "fade-in" : undefined}>
              {metric.value}
            </span>
            {metric.previous ? (
              <span className="text-xs font-normal text-copy-muted line-through" aria-label={wasLabel(metric.previous)}>
                {metric.previous}
              </span>
            ) : null}
          </p>
        </div>
      ))}
    </section>
  )
}

/** The steps, bottom center: done, current, to come; click to jump. */
function StepRail({
  play,
  lesson,
  stepName,
}: {
  play: PlayMode
  lesson: ResolvedLesson
  stepName: (index: number) => string
}) {
  const t = useTranslations("lesson")
  return (
    <div className="pointer-events-none absolute right-[26rem] bottom-3 left-3 z-30 flex justify-center max-md:hidden">
      <nav
        aria-label={t("rail")}
        data-export-ignore
        className="glass island-enter pointer-events-auto max-w-full overflow-x-auto rounded-2xl px-3 py-2"
      >
        <ol className="flex items-start gap-1">
          {lesson.steps.map((step, index) => {
            const state = index < play.stepIndex ? "done" : index === play.stepIndex ? "current" : "todo"
            const name = stepName(index)
            return (
              <li key={step.id} className="flex">
                <button
                  type="button"
                  aria-current={state === "current" ? "step" : undefined}
                  aria-label={t("goTo", { number: index + 1, name })}
                  onClick={() => play.goToStep(index)}
                  className="group flex w-16 flex-col items-center gap-1 rounded-lg py-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <span
                    className={cn(
                      "tabular flex size-6 items-center justify-center rounded-full text-[11px] font-semibold transition-colors",
                      state === "current" && "bg-brand text-on-brand",
                      state === "done" && "bg-accent-dim text-brand-ink",
                      state === "todo" && "border border-surface-border text-copy-muted group-hover:text-copy-primary",
                    )}
                  >
                    {index + 1}
                  </span>
                  <span
                    className={cn(
                      "w-full truncate text-center text-[10px]",
                      state === "current" ? "font-semibold text-copy-primary" : "text-copy-muted",
                    )}
                  >
                    {name}
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
      </nav>
    </div>
  )
}

/**
 * The step's card, in the canvas above what it describes. It keeps its
 * size on screen whatever the zoom.
 */
function LessonCard({
  card,
  anchorIds,
}: {
  card: { title: string; lines: string[] }
  anchorIds: ReadonlySet<string>
}) {
  const reactFlow = useReactFlow<CanvasNode, CanvasEdge>()
  const zoom = useStore((state) => state.transform[2])
  // Recomputed each render: nodes are measured after they appear.
  let left = Infinity
  let top = Infinity
  for (const id of anchorIds) {
    const node = reactFlow.getInternalNode(id)
    if (!node) continue
    left = Math.min(left, node.internals.positionAbsolute.x)
    top = Math.min(top, node.internals.positionAbsolute.y)
  }
  if (!Number.isFinite(left)) return null
  return (
    <div
      aria-hidden
      data-export-ignore
      className="pointer-events-none absolute"
      style={{
        left,
        top: top - 16 / zoom,
        transform: `translateY(-100%) scale(${1 / zoom})`,
        transformOrigin: "bottom left",
        zIndex: 2000,
      }}
    >
      <div className="fade-in w-80 rounded-xl border border-surface-border bg-surface px-3 py-2.5 shadow-card">
        <p className="kicker text-brand-ink">{card.title}</p>
        <pre className="mt-1.5 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-copy-primary">
          {card.lines.join("\n")}
        </pre>
      </div>
    </div>
  )
}

/** Gap between two connections of a route, and the rest before it loops. */
const ROUTE_GAP_MS = 120
const ROUTE_REST_MS = 900

/** A packet that travels the step's route, connection after connection, in a loop. */
function LessonPacket({ path, edges }: { path: readonly string[]; edges: readonly CanvasEdge[] }) {
  const steps = useMemo(
    () =>
      path.flatMap((id): PacketStep[] => {
        const edge = edges.find((item) => item.id === id)
        if (!edge) return []
        const heads = edgeArrowheadsOf(edge.data)
        const atStart = heads.start !== "none"
        const atEnd = heads.end !== "none"
        return [
          {
            edgeId: id,
            flow: edge.data?.flow,
            reversed: atStart && !atEnd,
            twoWay: atStart && atEnd,
          },
        ]
      }),
    [path, edges],
  )
  const [index, setIndex] = useState(0)
  const clock = useRef(0)

  useEffect(() => {
    if (steps.length === 0) return
    let frame = 0
    let last = performance.now()
    let current = 0
    const tick = (now: number) => {
      clock.current += now - last
      last = now
      const step = steps[current]
      const isLast = current === steps.length - 1
      const duration = stepTravelMs(step) + (isLast ? ROUTE_REST_MS : ROUTE_GAP_MS)
      if (clock.current >= duration) {
        current = isLast ? 0 : current + 1
        clock.current = 0
        setIndex(current)
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [steps])

  const step = steps[index]
  return step ? <PlayPacket step={step} clock={clock} /> : null
}
