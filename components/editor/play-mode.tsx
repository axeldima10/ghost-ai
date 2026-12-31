"use client"

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react"

import { useReactFlow, useStore, ViewportPortal, type ReactFlowInstance } from "@xyflow/react"
import {
  ChevronDown,
  Clapperboard,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  X,
} from "lucide-react"
import { useTranslations } from "next-intl"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { LessonMode } from "@/components/editor/lesson-mode"
import {
  PLAY_SPEEDS,
  playHighlightOf,
  usePlayModeContext,
  type PlayMode,
} from "@/hooks/use-play-mode"
import { isEditableTarget, isOverlayOpen } from "@/hooks/useKeyboardShortcuts"
import type { CanvasFlow, FlowStep } from "@/lib/canvas-flows"
import { isComponentNode } from "@/lib/canvas-nodes"
import { edgeProtocolName } from "@/lib/edge-protocols"
import {
  packetProgress,
  REPLICATION_LAG,
  STEP_TRAVEL_MS,
  stepTravelMs,
} from "@/lib/flow-timing"
import { hopMessage, type HopMessage } from "@/lib/lessons"
import { exportIdOfFlow } from "@/lib/story"
import { cn } from "@/lib/utils"
import type { CanvasEdge, CanvasNode } from "@/types/canvas"

type RawTranslate = {
  raw: (key: string) => unknown
  has: (key: string) => boolean
}

/** Names as on the canvas: a component's label, else its kind's name. */
export function useFlowNames(nodes: readonly CanvasNode[] | undefined) {
  const t = useTranslations("play")
  const tKinds = useTranslations("canvas.components.kinds")
  const tRoles = useTranslations("canvas.components.roles")
  const tAll = useTranslations() as unknown as RawTranslate
  const byId = useMemo(() => new Map((nodes ?? []).map((node) => [node.id, node])), [nodes])

  const componentName = useCallback(
    (id: string) => {
      const node = byId.get(id)
      if (!node || !isComponentNode(node)) return t("unnamed")
      const label = node.data.label.trim()
      if (label) return label
      return node.data.kind ? tKinds(node.data.kind) : t("unnamed")
    },
    [byId, t, tKinds],
  )

  const flowName = useCallback(
    (flow: CanvasFlow) =>
      flow.designed
        ? flow.designed.name
        : flow.scenario
        ? String(tAll.raw(`scenarios.${flow.scenario.messageKey}.${flow.scenario.scenarioId}.name`))
        : t("flowName", { name: componentName(flow.entryId) }),
    [componentName, t, tAll],
  )

  /**
   * A scenario hop's message and sentence (spec 47b), or a designed step's
   * message and note (spec 53); null on a computed flow.
   */
  const hopText = useCallback(
    (flow: CanvasFlow, index: number) => {
      if (flow.designed) {
        return { message: flow.designed.messages[index] ?? "", explain: flow.designed.notes[index] ?? "" }
      }
      if (!flow.scenario) return null
      const key = `scenarios.${flow.scenario.messageKey}.${flow.scenario.scenarioId}.hops.${index + 1}`
      // Read from the canvas as it is now: the store's technology decides
      // how the request is written (spec 51).
      const message = hopMessage(
        tAll.raw(`${key}.message`) as HopMessage,
        flow,
        flow.steps[index],
        (id) => byId.get(id),
      )
      return { message, explain: String(tAll.raw(`${key}.explain`)) }
    },
    [byId, tAll],
  )

  /** "protocol · flow · note", each when set. */
  const stepDetails = useCallback(
    (step: FlowStep) =>
      [
        step.protocol ? edgeProtocolName(step.protocol) : "",
        step.flow ? t(`flows.${step.flow}`) : "",
        step.note ?? "",
      ]
        .filter(Boolean)
        .join(" · "),
    [t],
  )

  /**
   * A component's kind and its role: in this architecture for a scenario
   * (spec 47b), else what its kind is for, with its own description.
   */
  const componentIntro = useCallback(
    (id: string, flow?: CanvasFlow) => {
      const node = byId.get(id)
      if (!node || !isComponentNode(node)) return null
      const kind = node.data.kind
      const local = flow?.scenario?.locals[id]
      const roleKey = local ? `scenarios.${flow?.scenario?.messageKey}.roles.${local}` : null
      if (roleKey && tAll.has(roleKey)) {
        return { kind: kind ? tKinds(kind) : null, role: String(tAll.raw(roleKey)), description: null }
      }
      return {
        kind: kind ? tKinds(kind) : null,
        role: kind ? tRoles(kind) : null,
        description: node.data.description?.trim() || null,
      }
    },
    [byId, tAll, tKinds, tRoles],
  )

  return { componentName, flowName, hopText, stepDetails, componentIntro }
}

/** Space kept clear of the chrome on a request path, in screen pixels (with room for the role cards, spec 47b). */
const PATH_VIEW_MARGIN = { top: 76 + 150, right: 150, bottom: 180, left: 150 }

/** Space around what is shown when the view fits it, in canvas pixels. */
const FIT_PADDING = 48

/**
 * Eases the view to fit the shown nodes inside the area left by the margins
 * (screen pixels), never zooming in past 100 %. Edges in `ids` are ignored.
 */
export function fitViewToShown(
  reactFlow: ReactFlowInstance<CanvasNode, CanvasEdge>,
  ids: Iterable<string>,
  margin: { top: number; right: number; bottom: number; left: number },
  reducedMotion: boolean,
) {
  const surface = document.querySelector<HTMLElement>(".react-flow")
  if (!surface) return
  let box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }
  for (const id of ids) {
    const node = reactFlow.getInternalNode(id)
    if (!node) continue
    const { x, y } = node.internals.positionAbsolute
    box = {
      left: Math.min(box.left, x),
      top: Math.min(box.top, y),
      right: Math.max(box.right, x + (node.measured.width ?? 0)),
      bottom: Math.max(box.bottom, y + (node.measured.height ?? 0)),
    }
  }
  if (!Number.isFinite(box.left)) return
  const { width, height } = surface.getBoundingClientRect()
  const areaWidth = Math.max(width - margin.left - margin.right, 1)
  const areaHeight = Math.max(height - margin.top - margin.bottom, 1)
  const boxWidth = box.right - box.left + FIT_PADDING * 2
  const boxHeight = box.bottom - box.top + FIT_PADDING * 2
  const zoom = Math.max(0.1, Math.min(1, areaWidth / boxWidth, areaHeight / boxHeight))
  const centerX = (box.left + box.right) / 2
  const centerY = (box.top + box.bottom) / 2
  void reactFlow.setViewport(
    {
      x: margin.left + areaWidth / 2 - centerX * zoom,
      y: margin.top + areaHeight / 2 - centerY * zoom,
      zoom,
    },
    { duration: reducedMotion ? 0 : 600 },
  )
}

/**
 * Play mode's overlay (spec 47), inside the canvas: the packet travelling
 * along the current connection, the caption card with its controls, the
 * keyboard (Space, ← →, Home, Escape), the gentle pan that keeps the step in
 * view and the polite announcement of each step. Renders nothing when not
 * playing.
 */
export function PlayMode({
  onExit,
  onExport,
}: {
  /** Leaves play mode (focus goes back to the Play button). */
  onExit: () => void
  /** Opens the animated export on what is played (an export ID, spec 47c). */
  onExport: (sourceId: string) => void
}) {
  const play = usePlayModeContext()
  if (play?.session?.kind === "lesson" && play.lesson) {
    return <LessonMode play={play} onExit={onExit} onExport={() => onExport(`lesson:${play.lesson!.key}`)} />
  }
  if (!play?.session || !play.flow || !play.step) return null
  return <PlayOverlay play={play} onExit={onExit} onExport={onExport} />
}

interface PlayOverlayProps {
  play: PlayMode
  onExit: () => void
  onExport: (sourceId: string) => void
}

function PlayOverlay({ play, onExit, onExport }: PlayOverlayProps) {
  const t = useTranslations("play")
  const reactFlow = useReactFlow<CanvasNode, CanvasEdge>()
  const flow = play.flow as CanvasFlow
  const step = play.step as FlowStep
  const total = flow.steps.length
  const isLast = play.stepIndex === total - 1
  const names = useFlowNames(play.session?.nodes)
  const source = names.componentName(step.source)
  const target = names.componentName(step.target)
  const details = names.stepDetails(step)
  const hop = names.hopText(flow, play.stepIndex)
  // Components that appear at this step: the entry on the first step, then
  // each target reached for the first time.
  const introduced = useMemo(() => {
    const reached = new Set<string>()
    for (const earlier of flow.steps.slice(0, play.stepIndex)) {
      reached.add(earlier.source)
      reached.add(earlier.target)
    }
    const candidates = [...new Set([flow.entryId, step.source, step.target])]
    return candidates
      .filter((id) => !reached.has(id))
      .flatMap((id) => {
        const intro = names.componentIntro(id, flow)
        return intro ? [{ id, name: names.componentName(id), isEntry: id === flow.entryId, ...intro }] : []
      })
  }, [flow, step, play.stepIndex, names])
  // Left to right, so two cards can sit side by side.
  const xOf = (id: string) => reactFlow.getInternalNode(id)?.internals.positionAbsolute.x ?? 0
  const cards = [...introduced].sort((first, second) => xOf(first.id) - xOf(second.id))
  const playButtonRef = useRef<HTMLButtonElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)

  // Keyboard users land on the play / pause button.
  useEffect(() => {
    playButtonRef.current?.focus()
  }, [])

  // Keys while playing. Space is taken on keydown and keyup, so a focused
  // button is not pressed as well.
  const latest = useRef({ play, onExit })
  useEffect(() => {
    latest.current = { play, onExit }
  })
  useEffect(() => {
    function isOurs(event: KeyboardEvent) {
      return !event.defaultPrevented && !isEditableTarget(event.target) && !isOverlayOpen()
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (!isOurs(event) || event.altKey || event.metaKey || event.ctrlKey) return
      const { play: current, onExit: exit } = latest.current
      const actions: Record<string, () => void> = {
        " ": current.togglePlay,
        ArrowLeft: current.previous,
        ArrowRight: current.next,
        Home: current.restart,
        Escape: exit,
      }
      const action = actions[event.key]
      if (!action) return
      event.preventDefault()
      event.stopPropagation()
      if (!event.repeat || event.key !== " ") action()
    }
    function handleKeyUp(event: KeyboardEvent) {
      if (event.key === " " && isOurs(event)) event.preventDefault()
    }
    window.addEventListener("keydown", handleKeyDown, true)
    window.addEventListener("keyup", handleKeyUp, true)
    return () => {
      window.removeEventListener("keydown", handleKeyDown, true)
      window.removeEventListener("keyup", handleKeyUp, true)
    }
  }, [])

  // The view follows the diagram as it builds: fit what is shown, leaving
  // the caption card clear.
  const { reducedMotion } = play
  const shown = useMemo(
    () => playHighlightOf(play)?.shown ?? null,
    // Only the step matters, not the clock or the controls.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [play.session, play.flow, play.stepIndex],
  )
  useEffect(() => {
    if (!shown) return
    const bottom = (cardRef.current?.offsetHeight ?? 140) + 40
    fitViewToShown(reactFlow, shown, { ...PATH_VIEW_MARGIN, bottom }, reducedMotion)
  }, [shown, reactFlow, reducedMotion])

  const announcement = t("announce", {
    number: step.number,
    total,
    source,
    target,
    action: step.action,
  })

  return (
    <>
      <ViewportPortal>
        {!play.reducedMotion ? <PlayPacket step={step} clock={play.clock} /> : null}
        {cards.map((intro, index) => (
          <ComponentRoleCard
            align={cards.length < 2 ? "center" : index === 0 ? "end" : "start"}
            key={`${intro.id}-${play.stepIndex}-${play.replayCount}`}
            id={intro.id}
            heading={intro.isEntry ? t("caption.start") : t("caption.new")}
            name={intro.name}
            kind={intro.kind && intro.kind !== intro.name ? intro.kind : null}
            role={intro.role}
            description={intro.description}
          />
        ))}
      </ViewportPortal>
      <div
        ref={cardRef}
        role="region"
        aria-label={t("caption.label")}
        data-export-ignore
        className="glass island-enter absolute left-1/2 z-40 flex max-h-[55dvh] w-[min(42rem,calc(100%-1.5rem))] -translate-x-1/2 flex-col gap-2 overflow-y-auto rounded-2xl p-3 max-md:bottom-16 md:bottom-4"
      >
        <div className="flex min-w-0 items-start gap-3">
          <span className="kicker tabular mt-0.5 shrink-0 text-brand-ink">
            {t("caption.step", { number: step.number, total })}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-copy-primary">
              {t("caption.route", { source, target })}
              {step.back ? (
                <span className="ml-2 font-normal text-copy-muted">{t("caption.response")}</span>
              ) : null}
            </p>
            {hop ? (
              <>
                <p className="mt-1 rounded-lg bg-subtle px-2 py-1 font-mono text-xs break-words text-copy-primary">
                  {hop.message}
                </p>
                {hop.explain ? <p className="mt-1 text-sm text-copy-secondary">{hop.explain}</p> : null}
              </>
            ) : (
              <>
                {step.action ? <p className="text-sm text-copy-secondary">{step.action}</p> : null}
                <p className="mt-1 text-sm text-copy-primary">
                  {t(`how.${step.flow ?? "sync"}`, { source, target })}
                </p>
                {details ? (
                  <p className="truncate font-mono text-[11px] text-copy-muted">{details}</p>
                ) : null}
              </>
            )}
            {play.stepIndex === 0 && flow.designed && flow.designed.skipped > 0 ? (
              <p className="text-xs text-warning">
                {t("designed.skippedSteps", { count: flow.designed.skipped })}
              </p>
            ) : null}
            {isLast && flow.remaining > 0 ? (
              <p className="text-xs text-copy-muted">
                {t("caption.more", { count: flow.remaining })}
              </p>
            ) : null}
          </div>
        </div>
        <PlayControls
          play={play}
          playButtonRef={playButtonRef}
          onExit={onExit}
          onExport={() => onExport(exportIdOfFlow(flow))}
          flowName={names.flowName}
        />
        {play.reducedMotion ? (
          <p className="text-xs text-copy-muted">{t("caption.reducedMotion")}</p>
        ) : null}
        <p aria-live="polite" className="sr-only">
          {announcement}
        </p>
      </div>
    </>
  )
}

/**
 * The role of a component reached for the first time (spec 47b), in the
 * canvas above it. It keeps its size on screen whatever the zoom.
 */
function ComponentRoleCard({
  align,
  id,
  heading,
  name,
  kind,
  role,
  description,
}: {
  /** Two cards side by side: the first ends at its component's right edge, the second starts at its left edge. */
  align: "center" | "start" | "end"
  id: string
  heading: string
  name: string
  kind: string | null
  role: string | null
  description: string | null
}) {
  const reactFlow = useReactFlow<CanvasNode, CanvasEdge>()
  const zoom = useStore((state) => state.transform[2])
  const node = reactFlow.getInternalNode(id)
  if (!node) return null
  const { x, y } = node.internals.positionAbsolute
  const width = node.measured.width ?? 0
  return (
    <div
      aria-hidden
      data-export-ignore
      className="pointer-events-none absolute"
      style={{
        left: align === "center" ? x + width / 2 : align === "start" ? x : x + width,
        top: y - 12 / zoom,
        transform: `translate(${align === "center" ? "-50%" : align === "start" ? "0" : "-100%"}, -100%) scale(${1 / zoom})`,
        transformOrigin: align === "center" ? "bottom center" : align === "start" ? "bottom left" : "bottom right",
        zIndex: 2000,
      }}
    >
      <div className="fade-in w-72 rounded-xl border border-surface-border bg-surface px-3 py-2 shadow-card">
        <p className="text-xs text-copy-muted">
          <span className="font-semibold text-brand-ink">{heading}</span>
          {" · "}
          <span className="font-medium text-copy-primary">{name}</span>
          {kind ? ` · ${kind}` : null}
        </p>
        {role ? <p className="mt-0.5 text-sm leading-snug text-copy-secondary">{role}</p> : null}
        {description ? <p className="mt-0.5 text-xs text-copy-muted">{description}</p> : null}
      </div>
    </div>
  )
}

const controlClass =
  "inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-copy-secondary outline-none transition-colors duration-(--duration-fast) hover:bg-subtle hover:text-copy-primary focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-40"

interface PlayControlsProps {
  play: PlayMode
  playButtonRef: React.Ref<HTMLButtonElement>
  onExit: () => void
  onExport: () => void
  flowName: (flow: CanvasFlow) => string
}

function PlayControls({ play, playButtonRef, onExit, onExport, flowName }: PlayControlsProps) {
  const t = useTranslations("play.controls")
  const tDesigned = useTranslations("play.designed")
  const flows = play.session?.flows ?? []
  // Designed flows come first in the list (spec 53).
  const designedCount = flows.filter((flow) => flow.designed).length
  const total = play.flow?.steps.length ?? 0

  return (
    <div role="toolbar" aria-label={t("label")} className="flex flex-wrap items-center gap-1">
      <button
        type="button"
        className={controlClass}
        aria-label={t("previous")}
        title={t("previous")}
        disabled={play.stepIndex === 0}
        onClick={play.previous}
      >
        <SkipBack className="size-4" />
      </button>
      <button
        ref={playButtonRef}
        type="button"
        className={cn(controlClass, "bg-accent-dim text-brand-ink hover:bg-accent-dim")}
        aria-label={play.isRunning ? t("pause") : t("play")}
        title={play.isRunning ? t("pause") : t("play")}
        disabled={play.reducedMotion}
        onClick={play.togglePlay}
      >
        {play.isRunning ? <Pause className="size-4" /> : <Play className="size-4" />}
      </button>
      <button
        type="button"
        className={controlClass}
        aria-label={t("next")}
        title={t("next")}
        disabled={play.stepIndex >= total - 1}
        onClick={play.next}
      >
        <SkipForward className="size-4" />
      </button>
      <button
        type="button"
        className={controlClass}
        aria-label={t("restart")}
        title={t("restart")}
        onClick={play.restart}
      >
        <RotateCcw className="size-4" />
      </button>
      <div
        role="radiogroup"
        aria-label={t("speed")}
        className="ml-1 flex rounded-lg border border-surface-border bg-subtle/60 p-0.5"
      >
        {PLAY_SPEEDS.map((speed) => (
          <button
            key={speed}
            type="button"
            role="radio"
            aria-checked={play.speed === speed}
            aria-label={t("speedOption", { speed })}
            disabled={play.reducedMotion}
            onClick={() => play.setSpeed(speed)}
            className="tabular h-7 rounded-md px-2 text-xs font-medium text-copy-muted outline-none transition-colors hover:text-copy-primary focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-40 aria-checked:bg-elevated aria-checked:text-copy-primary aria-checked:shadow-card"
          >
            {t("speedOption", { speed })}
          </button>
        ))}
      </div>
      {flows.length > 1 && play.flow ? (
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={t("flowPicker", { flow: flowName(play.flow) })}
            className="ml-1 inline-flex h-8 max-w-48 items-center gap-1 rounded-lg px-2 text-xs font-medium text-copy-secondary outline-none hover:bg-subtle hover:text-copy-primary focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <span className="truncate">{flowName(play.flow)}</span>
            <ChevronDown className="size-3.5 shrink-0" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="center"
            side="top"
            sideOffset={8}
            className="glass-strong bg-glass-strong w-auto min-w-48 rounded-xl p-1 shadow-glass ring-0"
          >
            {/* Designed flows (spec 53) first, under their own heading. */}
            {designedCount > 0 ? (
              <>
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="kicker px-2">{tDesigned("designedFlows")}</DropdownMenuLabel>
                  <DropdownMenuRadioGroup
                    value={play.flowIndex < designedCount ? String(play.flowIndex) : ""}
                    onValueChange={(value) => play.selectFlow(Number(value))}
                  >
                    {flows.slice(0, designedCount).map((flow, index) => (
                      <DropdownMenuRadioItem key={flow.id} value={String(index)} className="rounded-lg px-2 py-1.5">
                        {flowName(flow)}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuGroup>
                {flows.length > designedCount ? <DropdownMenuSeparator /> : null}
              </>
            ) : null}
            <DropdownMenuRadioGroup
              value={play.flowIndex >= designedCount ? String(play.flowIndex) : ""}
              onValueChange={(value) => play.selectFlow(Number(value))}
            >
              {flows.slice(designedCount).map((flow, offset) => (
                <DropdownMenuRadioItem
                  key={flow.id}
                  value={String(designedCount + offset)}
                  className="rounded-lg px-2 py-1.5"
                >
                  {flowName(flow)}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
      <span className="ml-auto" />
      <button
        type="button"
        className={controlClass}
        aria-label={t("export")}
        title={t("export")}
        onClick={onExport}
      >
        <Clapperboard className="size-4" />
      </button>
      <button
        type="button"
        onClick={onExit}
        className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-copy-secondary outline-none transition-colors hover:bg-subtle hover:text-copy-primary focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <X className="size-4" />
        {t("exit")}
      </button>
    </div>
  )
}

/** Packet radius, in canvas pixels. */
const PACKET_RADIUS = 6

/** What a packet needs from the connection it travels. */
export type PacketStep = Pick<FlowStep, "edgeId" | "flow" | "reversed" | "twoWay">

/** The packet(s) on a connection, moved every frame from the clock. */
export function PlayPacket({ step, clock }: { step: PacketStep; clock: RefObject<number> }) {
  const packets = useRef<(SVGCircleElement | null)[]>([])
  const [visible, setVisible] = useState(false)
  const hollow = step.flow === "async" || step.flow === "stream"
  const count = step.flow === "replication" ? 2 : 1

  useEffect(() => {
    const selector = `.react-flow__edge[data-id="${CSS.escape(step.edgeId)}"] .react-flow__edge-path`
    let frame = 0
    const tick = () => {
      const path = document.querySelector<SVGPathElement>(selector)
      const length = path?.getTotalLength() ?? 0
      setVisible(Boolean(path && length > 0))
      if (path && length > 0) {
        const ms = Math.min(clock.current, stepTravelMs(step))
        packets.current.forEach((circle, index) => {
          if (!circle) return
          const lag = index * REPLICATION_LAG * STEP_TRAVEL_MS
          const point = path.getPointAtLength(packetProgress(step, Math.max(ms - lag, 0)) * length)
          circle.setAttribute("cx", String(point.x))
          circle.setAttribute("cy", String(point.y))
        })
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [step, clock])

  return (
    <svg
      aria-hidden
      data-export-ignore
      className="pointer-events-none absolute top-0 left-0 overflow-visible"
      style={{ width: 1, height: 1, zIndex: 2000, opacity: visible ? 1 : 0 }}
    >
      {Array.from({ length: count }, (_, index) => (
        <circle
          key={index}
          ref={(element) => {
            packets.current[index] = element
          }}
          r={PACKET_RADIUS}
          style={{
            fill: hollow ? "var(--bg-base)" : "var(--accent-primary)",
            stroke: "var(--accent-primary)",
            strokeWidth: hollow ? 2.5 : 0,
            filter: "drop-shadow(0 0 6px color-mix(in srgb, var(--accent-primary) 60%, transparent))",
          }}
        />
      ))}
    </svg>
  )
}
