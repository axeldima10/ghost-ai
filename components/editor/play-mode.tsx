"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { useReactFlow, ViewportPortal } from "@xyflow/react"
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
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { PLAY_SPEEDS, usePlayModeContext, type PlayMode } from "@/hooks/use-play-mode"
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
import { cn } from "@/lib/utils"
import type { CanvasEdge, CanvasNode } from "@/types/canvas"

/** Names as on the canvas: a component's label, else its kind's name. */
export function useFlowNames(nodes: readonly CanvasNode[] | undefined) {
  const t = useTranslations("play")
  const tKinds = useTranslations("canvas.components.kinds")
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
    (flow: CanvasFlow) => t("flowName", { name: componentName(flow.id) }),
    [componentName, t],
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

  return { componentName, flowName, stepDetails }
}

/** Space kept clear of the chrome when panning to a step, in screen pixels. */
const VIEW_MARGIN = { top: 76, right: 24, bottom: 180, left: 24 }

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
  /** Opens the animated export for the flow being played. */
  onExport: (flowId: string) => void
}) {
  const play = usePlayModeContext()
  if (!play?.session || !play.flow || !play.step) return null
  return <PlayOverlay play={play} onExit={onExit} onExport={onExport} />
}

interface PlayOverlayProps {
  play: PlayMode
  onExit: () => void
  onExport: (flowId: string) => void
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

  // Keep the current step in view: pan gently, zoom out only when it does
  // not fit at the current zoom.
  const { reducedMotion } = play
  useEffect(() => {
    const ends = [step.source, step.target]
      .map((id) => reactFlow.getInternalNode(id))
      .filter((node) => node !== undefined)
    const surface = document.querySelector<HTMLElement>(".react-flow")
    if (ends.length === 0 || !surface) return
    const box = ends.reduce(
      (bounds, node) => {
        const { x, y } = node.internals.positionAbsolute
        const width = node.measured.width ?? 0
        const height = node.measured.height ?? 0
        return {
          left: Math.min(bounds.left, x),
          top: Math.min(bounds.top, y),
          right: Math.max(bounds.right, x + width),
          bottom: Math.max(bounds.bottom, y + height),
        }
      },
      { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity },
    )
    const { width, height } = surface.getBoundingClientRect()
    const bottomMargin = (cardRef.current?.offsetHeight ?? 120) + 40
    const area = {
      left: VIEW_MARGIN.left,
      top: VIEW_MARGIN.top,
      right: width - VIEW_MARGIN.right,
      bottom: height - Math.max(VIEW_MARGIN.bottom, bottomMargin),
    }
    const viewport = reactFlow.getViewport()
    const toScreen = (x: number, y: number) => ({
      x: x * viewport.zoom + viewport.x,
      y: y * viewport.zoom + viewport.y,
    })
    const topLeft = toScreen(box.left, box.top)
    const bottomRight = toScreen(box.right, box.bottom)
    const visible =
      topLeft.x >= area.left &&
      topLeft.y >= area.top &&
      bottomRight.x <= area.right &&
      bottomRight.y <= area.bottom
    if (visible) return
    const areaWidth = Math.max(area.right - area.left, 1)
    const areaHeight = Math.max(area.bottom - area.top, 1)
    const fits =
      (box.right - box.left) * viewport.zoom <= areaWidth &&
      (box.bottom - box.top) * viewport.zoom <= areaHeight
    const zoom = fits
      ? viewport.zoom
      : Math.max(
          0.1,
          Math.min(
            viewport.zoom,
            (areaWidth * 0.9) / (box.right - box.left),
            (areaHeight * 0.9) / (box.bottom - box.top),
          ),
        )
    const centerX = (box.left + box.right) / 2
    const centerY = (box.top + box.bottom) / 2
    void reactFlow.setViewport(
      {
        x: (area.left + area.right) / 2 - centerX * zoom,
        y: (area.top + area.bottom) / 2 - centerY * zoom,
        zoom,
      },
      { duration: reducedMotion ? 0 : 500 },
    )
  }, [step, reactFlow, reducedMotion])

  const announcement = t("announce", {
    number: step.number,
    total,
    source,
    target,
    action: step.action,
  })

  return (
    <>
      {!play.reducedMotion && (
        <ViewportPortal>
          <PlayPacket step={step} play={play} />
        </ViewportPortal>
      )}
      <div
        ref={cardRef}
        role="region"
        aria-label={t("caption.label")}
        data-export-ignore
        className="glass island-enter absolute left-1/2 z-40 flex w-[min(42rem,calc(100%-1.5rem))] -translate-x-1/2 flex-col gap-2 rounded-2xl p-3 max-md:bottom-16 md:bottom-4"
      >
        <div className="flex min-w-0 items-start gap-3">
          <span className="kicker tabular mt-0.5 shrink-0 text-brand-ink">
            {t("caption.step", { number: step.number, total })}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-copy-primary">
              {t("caption.route", { source, target })}
            </p>
            {step.action ? (
              <p className="truncate text-sm text-copy-secondary">{step.action}</p>
            ) : null}
            {details ? (
              <p className="truncate font-mono text-[11px] text-copy-muted">{details}</p>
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
          onExport={() => onExport(flow.id)}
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
  const flows = play.session?.flows ?? []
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
            <DropdownMenuRadioGroup
              value={String(play.flowIndex)}
              onValueChange={(value) => play.selectFlow(Number(value))}
            >
              {flows.map((flow, index) => (
                <DropdownMenuRadioItem
                  key={flow.id}
                  value={String(index)}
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

/** The packet(s) on the current connection, moved every frame from the clock. */
function PlayPacket({ step, play }: { step: FlowStep; play: PlayMode }) {
  const packets = useRef<(SVGCircleElement | null)[]>([])
  const [visible, setVisible] = useState(false)
  const hollow = step.flow === "async" || step.flow === "stream"
  const count = step.flow === "replication" ? 2 : 1
  const { clock } = play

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
