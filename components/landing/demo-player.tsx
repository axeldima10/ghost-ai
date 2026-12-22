"use client"

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"

import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react"
import { useTranslations } from "next-intl"

import { ChoiceGroup } from "@/components/editor/choice-group"
import { ComponentIcon } from "@/components/editor/component-icon"
import { DemoDiagram, placeDemoCard, shownDiagram, VIEWPORT } from "@/components/landing/demo-diagram"
import { DemoFrame, ESTIMATED_HOP_CARD, HopCard } from "@/components/landing/demo-frame"
import { useLocalizeTemplate } from "@/hooks/use-localize-template"
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion"
import { isComponentNode } from "@/lib/canvas-nodes"
import { packetProgress, stepDurationMs } from "@/lib/flow-timing"
import { findScenarioFlows, hopMessage, type HopMessage } from "@/lib/lessons"
import {
  applyStack,
  CLOUD_NAMES,
  instantiateTemplate,
  STACK_CLOUDS,
  STACK_LANGUAGES,
  type StackCloud,
} from "@/lib/starter-templates"
import { urlShortener } from "@/lib/starter-templates/url-shortener"
import { technologyName, technologyOf } from "@/lib/technologies"
import { cn } from "@/lib/utils"

const iconButton =
  "inline-flex size-9 items-center justify-center rounded-xl border border-surface-border text-copy-secondary outline-none transition-colors duration-(--duration-fast) hover:bg-subtle hover:text-copy-primary focus-visible:ring-3 focus-visible:ring-ring/50"

/** A frame longer than this (a hidden tab) does not skip ahead. */
const MAX_FRAME_MS = 100

/**
 * The home page's example (spec 52): the URL shortener template played with
 * its real requests, in the cloud and language the visitor picks. Same data
 * and timing as play mode, without the editor. Plays by itself while it is
 * on screen; with reduced motion it only moves step by step, on request.
 */
export function DemoPlayer() {
  const t = useTranslations("landing.demo")
  const tPlay = useTranslations("play")
  const tStack = useTranslations("editor.templates.stack")
  const tAll = useTranslations() as unknown as { raw: (key: string) => unknown }
  const localize = useLocalizeTemplate()
  const reducedMotion = usePrefersReducedMotion()

  const [stack, setStack] = useState(urlShortener.stack)
  const [position, setPosition] = useState({ flow: 0, step: 0 })
  const [isPaused, setIsPaused] = useState(false)
  const [isOnScreen, setIsOnScreen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const packetRef = useRef<SVGCircleElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  /** The card's measured size, in the diagram's viewport units. */
  const [cardSize, setCardSize] = useState(ESTIMATED_HOP_CARD)
  /** The diagram's width in pixels: the card's size in units depends on it. */
  const [boxWidth, setBoxWidth] = useState(0)
  /** Time spent in the current step, in milliseconds. */
  const clock = useRef(0)

  const diagram = useMemo(() => {
    const template = applyStack(urlShortener, stack)
    return instantiateTemplate(template, localize(template))
  }, [stack, localize])
  const flows = useMemo(() => findScenarioFlows(diagram.nodes, diagram.edges), [diagram])
  const nodes = useMemo(() => new Map(diagram.nodes.map((node) => [node.id, node])), [diagram])

  const flow = flows[position.flow]
  const step = flow.steps[position.step]
  const isRunning = !isPaused && !reducedMotion && isOnScreen

  const nameOf = (id: string) => {
    const node = nodes.get(id)
    return node && isComponentNode(node) ? node.data.label : ""
  }
  const hopKey = (index: number) =>
    `scenarios.${flow.scenario?.messageKey}.${flow.scenario?.scenarioId}.hops.${index + 1}`
  const messageOf = (index: number) =>
    hopMessage(tAll.raw(`${hopKey(index)}.message`) as HopMessage, flow, flow.steps[index], (id) =>
      nodes.get(id),
    )

  function goTo(next: { flow: number; step: number }) {
    clock.current = 0
    setPosition(next)
  }
  /** One step on or back, through every request, around the end. */
  function move(by: 1 | -1) {
    const step = position.step + by
    if (step >= 0 && step < flow.steps.length) return goTo({ ...position, step })
    const index = (position.flow + by + flows.length) % flows.length
    goTo({ flow: index, step: by === 1 ? 0 : flows[index].steps.length - 1 })
  }

  useEffect(() => {
    const element = rootRef.current
    if (!element) return
    const observer = new IntersectionObserver(([entry]) => setIsOnScreen(entry.isIntersecting), {
      threshold: 0.25,
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!isRunning) return
    let last = performance.now()
    let frame = requestAnimationFrame(function tick(now) {
      clock.current += Math.min(now - last, MAX_FRAME_MS)
      last = now
      const packet = packetRef.current
      if (packet) {
        const along = packetProgress(step, clock.current)
        const { x1, y1, x2, y2 } = packet.dataset
        packet.setAttribute("cx", String(Number(x1) + (Number(x2) - Number(x1)) * along))
        packet.setAttribute("cy", String(Number(y1) + (Number(y2) - Number(y1)) * along))
      }
      if (clock.current < stepDurationMs(step)) {
        frame = requestAnimationFrame(tick)
        return
      }
      clock.current = 0
      setPosition((current) =>
        current.step + 1 < flows[current.flow].steps.length
          ? { ...current, step: current.step + 1 }
          : { flow: (current.flow + 1) % flows.length, step: 0 },
      )
    })
    return () => cancelAnimationFrame(frame)
  }, [isRunning, step, flows])

  const shown = useMemo(() => shownDiagram(diagram), [diagram])
  const placement = useMemo(() => placeDemoCard(shown, step, cardSize), [shown, step, cardSize])

  useEffect(() => {
    const box = cardRef.current?.parentElement
    if (!box) return
    const observer = new ResizeObserver(([entry]) => setBoxWidth(entry.contentRect.width))
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  // Measures the card once it has its text, before it is painted, so it is
  // placed with its real size.
  useLayoutEffect(() => {
    const card = cardRef.current
    if (!card || boxWidth === 0) return
    const perUnit = boxWidth / VIEWPORT.width
    const size = {
      width: Math.round((card.offsetWidth / perUnit) * 10) / 10,
      height: Math.round((card.offsetHeight / perUnit) * 10) / 10,
    }
    setCardSize((current) =>
      Math.abs(current.width - size.width) < 1 && Math.abs(current.height - size.height) < 1
        ? current
        : size,
    )
  }, [position, stack, boxWidth])

  const caption = {
    number: step.number,
    total: flow.steps.length,
    source: nameOf(step.source),
    target: nameOf(step.target),
    isResponse: step.back === true,
    message: messageOf(position.step),
    explain: String(tAll.raw(`${hopKey(position.step)}.explain`)),
  }
  const cloudName = (cloud: StackCloud) =>
    cloud === "agnostic" ? tStack("agnostic") : CLOUD_NAMES[cloud]

  return (
    <div ref={rootRef}>
      <DemoFrame
        diagram={
          <DemoDiagram
            diagram={diagram}
            label={t("diagram")}
            hop={step}
            packetRef={reducedMotion ? undefined : packetRef}
            packetKey={`${position.flow}-${position.step}`}
          />
        }
        card={
          <HopCard
            key={`${position.flow}-${position.step}-${stack.cloud}-${stack.language}`}
            cardRef={cardRef}
            placement={placement}
            {...caption}
          />
        }
        controls={
          <div role="group" aria-label={tPlay("controls.label")} className="flex items-center gap-1.5">
            <button
              type="button"
              className={iconButton}
              aria-label={tPlay("controls.previous")}
              title={tPlay("controls.previous")}
              onClick={() => move(-1)}
            >
              <ChevronLeft aria-hidden className="size-4" />
            </button>
            {!reducedMotion && (
              <button
                type="button"
                className={iconButton}
                aria-label={tPlay(isPaused ? "controls.play" : "controls.pause")}
                title={tPlay(isPaused ? "controls.play" : "controls.pause")}
                onClick={() => setIsPaused(!isPaused)}
              >
                {isPaused ? (
                  <Play aria-hidden className="size-4" />
                ) : (
                  <Pause aria-hidden className="size-4" />
                )}
              </button>
            )}
            <button
              type="button"
              className={iconButton}
              aria-label={tPlay("controls.next")}
              title={tPlay("controls.next")}
              onClick={() => move(1)}
            >
              <ChevronRight aria-hidden className="size-4" />
            </button>
          </div>
        }
        side={
          <>
            <ChoiceGroup
              label={tStack("cloud")}
              options={STACK_CLOUDS}
              value={stack.cloud}
              onPick={(cloud) => setStack({ ...stack, cloud })}
              render={cloudName}
            />
            <ChoiceGroup
              label={tStack("language")}
              options={STACK_LANGUAGES}
              value={stack.language}
              onPick={(language) => setStack({ ...stack, language })}
              render={(language) => {
                const kind = technologyOf(language)?.kind
                return (
                  <>
                    {kind && <ComponentIcon kind={kind} tech={language} />}
                    {technologyName(language)}
                  </>
                )
              }}
            />
            <ChoiceGroup
              label={t("requestPicker")}
              options={flows.map((_, index) => String(index))}
              value={String(position.flow)}
              onPick={(index) => goTo({ flow: Number(index), step: 0 })}
              render={(index) => {
                const scenario = flows[Number(index)].scenario
                return String(
                  tAll.raw(`scenarios.${scenario?.messageKey}.${scenario?.scenarioId}.name`),
                )
              }}
            />
            <ol aria-label={t("steps")} className="hidden flex-col lg:flex">
              {flow.steps.map((item, index) => {
                const isCurrent = index === position.step
                return (
                  <li key={item.number}>
                    <button
                      type="button"
                      aria-current={isCurrent ? "step" : undefined}
                      onClick={() => goTo({ ...position, step: index })}
                      className={cn(
                        "flex h-8 w-full items-center gap-2.5 rounded-xl px-2.5 text-left text-xs text-copy-secondary outline-none transition-colors duration-(--duration-fast) hover:bg-subtle hover:text-copy-primary focus-visible:ring-3 focus-visible:ring-ring/50",
                        isCurrent && "bg-accent-dim text-brand-ink hover:bg-accent-dim hover:text-brand-ink",
                      )}
                    >
                      <span className="tabular w-3 shrink-0 font-semibold">{item.number}</span>
                      <span className="truncate font-mono">{messageOf(index)}</span>
                    </button>
                  </li>
                )
              })}
            </ol>
          </>
        }
      />
      {/* Steps are read out when the visitor moves through them, not while it plays. */}
      <p aria-live="polite" className="sr-only">
        {isRunning ? "" : `${caption.source} → ${caption.target}. ${caption.explain}`}
      </p>
    </div>
  )
}
