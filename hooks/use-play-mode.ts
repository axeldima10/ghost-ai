"use client"

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from "react"

import { applyNodeChanges, type NodeChange } from "@xyflow/react"

import { computeFlows, type CanvasFlow, type FlowStep } from "@/lib/canvas-flows"
import { stepDurationMs, stepTravelMs } from "@/lib/flow-timing"
import type { CanvasEdge, CanvasNode } from "@/types/canvas"

/**
 * Play mode (spec 47): walks through the diagram's flows one connection at
 * a time. Local to each person: the canvas is shown as it was when play
 * started (`session.nodes` / `session.edges`), nothing is written to the
 * room or the server, and edits by others show once play ends.
 */

export const PLAY_SPEEDS = [0.5, 1, 2] as const
export type PlaySpeed = (typeof PLAY_SPEEDS)[number]

/** What play shows: the canvas as it was when play started, and its flows. */
export interface PlaySession {
  nodes: CanvasNode[]
  edges: CanvasEdge[]
  flows: CanvasFlow[]
}

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)"

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION_QUERY)
  query.addEventListener("change", onChange)
  return () => query.removeEventListener("change", onChange)
}

/** Whether the person asked for less motion (live). */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION_QUERY).matches,
    () => false,
  )
}

export interface PlayMode {
  session: PlaySession | null
  flowIndex: number
  flow: CanvasFlow | null
  stepIndex: number
  step: FlowStep | null
  /** Autoplay is running. */
  isRunning: boolean
  speed: PlaySpeed
  reducedMotion: boolean
  /**
   * Time spent in the current step, in 1× milliseconds (the packet's
   * position). A ref, so the packet can follow it every frame without
   * re-rendering the canvas.
   */
  clock: RefObject<number>
  /** Whether the canvas has a flow to play (reported by the canvas). */
  playable: boolean
  setPlayable: (playable: boolean) => void
  /** Starts play on a copy of the canvas; false when it has no flow. */
  start: (canvas: { nodes: CanvasNode[]; edges: CanvasEdge[] }) => boolean
  exit: () => void
  next: () => void
  previous: () => void
  restart: () => void
  togglePlay: () => void
  setSpeed: (speed: PlaySpeed) => void
  selectFlow: (index: number) => void
  /** Size changes React Flow measures while playing, kept locally only. */
  applyMeasurements: (changes: NodeChange<CanvasNode>[]) => void
}

/** The play state machine, owned by the workspace. */
export function usePlayMode(): PlayMode {
  const [session, setSession] = useState<PlaySession | null>(null)
  const [flowIndex, setFlowIndex] = useState(0)
  const [stepIndex, setStepIndex] = useState(0)
  const [isRunningState, setIsRunning] = useState(false)
  const [speed, setSpeed] = useState<PlaySpeed>(1)
  const [playable, setPlayable] = useState(false)
  const reducedMotion = usePrefersReducedMotion()
  const clock = useRef(0)

  const flow = session?.flows[flowIndex] ?? null
  const step = flow?.steps[stepIndex] ?? null
  // With reduced motion, steps only change on next / previous.
  const isRunning = isRunningState && !reducedMotion

  const goTo = useCallback((index: number) => {
    clock.current = 0
    setStepIndex(index)
  }, [])

  const start = useCallback(
    (canvas: { nodes: CanvasNode[]; edges: CanvasEdge[] }) => {
      const flows = computeFlows(canvas.nodes, canvas.edges)
      if (flows.length === 0) return false
      clock.current = 0
      setSession({
        nodes: canvas.nodes.map((node) => ({ ...node, selected: false })),
        edges: canvas.edges.map((edge) => ({ ...edge, selected: false })),
        flows,
      })
      setFlowIndex(0)
      setStepIndex(0)
      setIsRunning(true)
      return true
    },
    [],
  )

  const exit = useCallback(() => {
    setSession(null)
    setIsRunning(false)
    clock.current = 0
  }, [])

  const stepCount = flow?.steps.length ?? 0

  const next = useCallback(() => {
    if (stepIndex < stepCount - 1) goTo(stepIndex + 1)
  }, [goTo, stepIndex, stepCount])

  const previous = useCallback(() => {
    if (stepIndex > 0) goTo(stepIndex - 1)
  }, [goTo, stepIndex])

  const restart = useCallback(() => {
    goTo(0)
    if (!reducedMotion) setIsRunning(true)
  }, [goTo, reducedMotion])

  const togglePlay = useCallback(() => {
    if (reducedMotion || !flow) return
    if (isRunningState) {
      setIsRunning(false)
      return
    }
    // At the end of the flow, play starts over.
    const last = flow.steps[flow.steps.length - 1]
    if (stepIndex === flow.steps.length - 1 && clock.current >= stepDurationMs(last)) goTo(0)
    setIsRunning(true)
  }, [reducedMotion, flow, isRunningState, stepIndex, goTo])

  const selectFlow = useCallback(
    (index: number) => {
      setFlowIndex(index)
      goTo(0)
      if (!reducedMotion) setIsRunning(true)
    },
    [goTo, reducedMotion],
  )

  const applyMeasurements = useCallback((changes: NodeChange<CanvasNode>[]) => {
    const sizes = changes.filter((change) => change.type === "dimensions")
    if (sizes.length === 0) return
    setSession((current) =>
      current ? { ...current, nodes: applyNodeChanges(sizes, current.nodes) } : current,
    )
  }, [])

  // The clock: runs while autoplay is on, or until the packet of a step
  // chosen by hand has arrived. With reduced motion nothing moves.
  useEffect(() => {
    if (!step || reducedMotion) return
    const travelEnd = stepTravelMs(step)
    const duration = stepDurationMs(step)
    if (!isRunning && clock.current >= travelEnd) return
    let frame = 0
    let last = performance.now()
    const tick = (now: number) => {
      clock.current += (now - last) * speed
      last = now
      if (!isRunning) {
        if (clock.current >= travelEnd) {
          clock.current = travelEnd
          return
        }
      } else if (clock.current >= duration) {
        if (stepIndex < stepCount - 1) {
          goTo(stepIndex + 1)
        } else {
          clock.current = duration
          setIsRunning(false)
        }
        return
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [step, stepIndex, stepCount, isRunning, speed, reducedMotion, goTo])

  return useMemo(
    () => ({
      session,
      flowIndex,
      flow,
      stepIndex,
      step,
      isRunning,
      speed,
      reducedMotion,
      clock,
      playable,
      setPlayable,
      start,
      exit,
      next,
      previous,
      restart,
      togglePlay,
      setSpeed,
      selectFlow,
      applyMeasurements,
    }),
    [
      session,
      flowIndex,
      flow,
      stepIndex,
      step,
      isRunning,
      speed,
      reducedMotion,
      playable,
      start,
      exit,
      next,
      previous,
      restart,
      togglePlay,
      selectFlow,
      applyMeasurements,
    ],
  )
}

/** The workspace's play mode; null outside the workspace. */
export const PlayModeContext = createContext<PlayMode | null>(null)

export function usePlayModeContext(): PlayMode | null {
  return useContext(PlayModeContext)
}

/** What the canvas lights during play. */
export interface PlayHighlight {
  /** The connection being travelled. */
  edgeId: string | null
  /** The current step's two components. */
  lit: ReadonlySet<string>
  /** Components reached earlier in the flow. */
  visited: ReadonlySet<string>
}

/** The highlight of the current step (null when not playing). */
export function playHighlightOf(play: PlayMode | null): PlayHighlight | null {
  if (!play?.session) return null
  const { flow, step, stepIndex } = play
  if (!flow || !step) return { edgeId: null, lit: new Set(), visited: new Set() }
  const visited = new Set<string>([flow.id])
  for (const earlier of flow.steps.slice(0, stepIndex)) {
    visited.add(earlier.source)
    visited.add(earlier.target)
  }
  return { edgeId: step.edgeId, lit: new Set([step.source, step.target]), visited }
}

/** The current step's highlight, for the canvas items (null when not playing). */
export const PlayHighlightContext = createContext<PlayHighlight | null>(null)

export function usePlayHighlight(): PlayHighlight | null {
  return useContext(PlayHighlightContext)
}
