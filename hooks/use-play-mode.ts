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

import type { CanvasFlow, FlowStep } from "@/lib/canvas-flows"
import { stepDurationMs, stepTravelMs } from "@/lib/flow-timing"
import { findLessons, lessonFrameAt, playableFlows, type ResolvedLesson } from "@/lib/lessons"
import type { CanvasEdge, CanvasNode } from "@/types/canvas"

/**
 * Play mode (specs 47 and 47a): local to each person. The canvas is shown as
 * it was when play started (`session.nodes` / `session.edges`), nothing is
 * written to the room or the server, and edits by others show once play
 * ends. Two modes:
 *
 * - `path` (spec 47, building since 47a): a request travels the flow one
 *   connection at a time, and the diagram builds as it goes: only the
 *   components and connections reached so far are shown.
 * - `lesson` (spec 47a): the diagram builds one decision at a time, with
 *   the why of each part; the reader moves at their own pace.
 */

export const PLAY_SPEEDS = [0.5, 1, 2] as const
export type PlaySpeed = (typeof PLAY_SPEEDS)[number]

export type PlayKind = "path" | "lesson"

/** What play shows: the canvas as it was when play started. */
export interface PlaySession {
  kind: PlayKind
  nodes: CanvasNode[]
  edges: CanvasEdge[]
  flows: CanvasFlow[]
  lessons: ResolvedLesson[]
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

/** What the canvas offers to play (reported by the canvas). */
export interface PlayAvailability {
  /** It has a flow (a request path). */
  flows: boolean
  /** It has a lesson. */
  lessons: boolean
}

interface CanvasCopy {
  nodes: CanvasNode[]
  edges: CanvasEdge[]
}

export interface PlayMode {
  session: PlaySession | null
  /** The request path played (path mode). */
  flowIndex: number
  flow: CanvasFlow | null
  /** The lesson played (lesson mode). */
  lessonIndex: number
  lesson: ResolvedLesson | null
  stepIndex: number
  /** Steps in the current flow or lesson. */
  stepCount: number
  /** The current connection (path mode). */
  step: FlowStep | null
  /** Autoplay is running (path mode only). */
  isRunning: boolean
  speed: PlaySpeed
  reducedMotion: boolean
  /** Bumped by "Replay this step", so the step's animations run again. */
  replayCount: number
  /**
   * Time spent in the current step, in 1× milliseconds (the packet's
   * position, path mode). A ref, so the packet can follow it every frame
   * without re-rendering the canvas.
   */
  clock: RefObject<number>
  availability: PlayAvailability
  setAvailability: (availability: PlayAvailability) => void
  /** Plays a request path on a copy of the canvas; false when it has no flow. */
  start: (canvas: CanvasCopy) => boolean
  /** Starts the lesson on a copy of the canvas; false when it has none. */
  startLesson: (canvas: CanvasCopy) => boolean
  exit: () => void
  next: () => void
  previous: () => void
  restart: () => void
  goToStep: (index: number) => void
  togglePlay: () => void
  replay: () => void
  setSpeed: (speed: PlaySpeed) => void
  selectFlow: (index: number) => void
  selectLesson: (index: number) => void
  /** Size changes React Flow measures while playing, kept locally only. */
  applyMeasurements: (changes: NodeChange<CanvasNode>[]) => void
}

function copyOf(canvas: CanvasCopy) {
  return {
    nodes: canvas.nodes.map((node) => ({ ...node, selected: false })),
    edges: canvas.edges.map((edge) => ({ ...edge, selected: false })),
  }
}

/** The play state machine, owned by the workspace. */
export function usePlayMode(): PlayMode {
  const [session, setSession] = useState<PlaySession | null>(null)
  const [flowIndex, setFlowIndex] = useState(0)
  const [lessonIndex, setLessonIndex] = useState(0)
  const [stepIndex, setStepIndex] = useState(0)
  const [isRunningState, setIsRunning] = useState(false)
  const [speed, setSpeed] = useState<PlaySpeed>(1)
  const [replayCount, setReplayCount] = useState(0)
  const [availability, setAvailabilityState] = useState<PlayAvailability>({
    flows: false,
    lessons: false,
  })
  const reducedMotion = usePrefersReducedMotion()
  const clock = useRef(0)

  const kind = session?.kind ?? null
  const flow = kind === "path" ? (session?.flows[flowIndex] ?? null) : null
  const lesson = kind === "lesson" ? (session?.lessons[lessonIndex] ?? null) : null
  const step = flow?.steps[stepIndex] ?? null
  const stepCount = flow?.steps.length ?? lesson?.steps.length ?? 0
  // Lessons never autoplay; with reduced motion nothing does.
  const isRunning = isRunningState && !reducedMotion && kind === "path"

  const goTo = useCallback((index: number) => {
    clock.current = 0
    setStepIndex(index)
  }, [])

  const setAvailability = useCallback((next: PlayAvailability) => {
    setAvailabilityState((current) =>
      current.flows === next.flows && current.lessons === next.lessons ? current : next,
    )
  }, [])

  const start = useCallback((canvas: CanvasCopy) => {
    const flows = playableFlows(canvas.nodes, canvas.edges)
    if (flows.length === 0) return false
    clock.current = 0
    setSession({ kind: "path", ...copyOf(canvas), flows, lessons: [] })
    setFlowIndex(0)
    setStepIndex(0)
    setIsRunning(true)
    return true
  }, [])

  const startLesson = useCallback((canvas: CanvasCopy) => {
    const lessons = findLessons(canvas.nodes, canvas.edges)
    if (lessons.length === 0) return false
    clock.current = 0
    setSession({ kind: "lesson", ...copyOf(canvas), flows: [], lessons })
    setLessonIndex(0)
    setStepIndex(0)
    setIsRunning(false)
    return true
  }, [])

  const exit = useCallback(() => {
    setSession(null)
    setIsRunning(false)
    clock.current = 0
  }, [])

  const next = useCallback(() => {
    if (stepIndex < stepCount - 1) goTo(stepIndex + 1)
  }, [goTo, stepIndex, stepCount])

  const previous = useCallback(() => {
    if (stepIndex > 0) goTo(stepIndex - 1)
  }, [goTo, stepIndex])

  const restart = useCallback(() => {
    goTo(0)
    if (!reducedMotion && kind === "path") setIsRunning(true)
  }, [goTo, reducedMotion, kind])

  const goToStep = useCallback(
    (index: number) => {
      if (index >= 0 && index < stepCount) goTo(index)
    },
    [goTo, stepCount],
  )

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

  const replay = useCallback(() => {
    clock.current = 0
    setReplayCount((count) => count + 1)
  }, [])

  const selectFlow = useCallback(
    (index: number) => {
      setFlowIndex(index)
      goTo(0)
      if (!reducedMotion) setIsRunning(true)
    },
    [goTo, reducedMotion],
  )

  const selectLesson = useCallback(
    (index: number) => {
      setLessonIndex(index)
      goTo(0)
    },
    [goTo],
  )

  const applyMeasurements = useCallback((changes: NodeChange<CanvasNode>[]) => {
    const sizes = changes.filter((change) => change.type === "dimensions")
    if (sizes.length === 0) return
    setSession((current) =>
      current ? { ...current, nodes: applyNodeChanges(sizes, current.nodes) } : current,
    )
  }, [])

  // The clock (path mode): runs while autoplay is on, or until the packet
  // of a step chosen by hand has arrived. With reduced motion nothing moves.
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
  }, [step, stepIndex, stepCount, isRunning, speed, reducedMotion, goTo, replayCount])

  return useMemo(
    () => ({
      session,
      flowIndex,
      flow,
      lessonIndex,
      lesson,
      stepIndex,
      stepCount,
      step,
      isRunning,
      speed,
      reducedMotion,
      replayCount,
      clock,
      availability,
      setAvailability,
      start,
      startLesson,
      exit,
      next,
      previous,
      restart,
      goToStep,
      togglePlay,
      replay,
      setSpeed,
      selectFlow,
      selectLesson,
      applyMeasurements,
    }),
    [
      session,
      flowIndex,
      flow,
      lessonIndex,
      lesson,
      stepIndex,
      stepCount,
      step,
      isRunning,
      speed,
      reducedMotion,
      replayCount,
      availability,
      setAvailability,
      start,
      startLesson,
      exit,
      next,
      previous,
      restart,
      goToStep,
      togglePlay,
      replay,
      selectFlow,
      selectLesson,
      applyMeasurements,
    ],
  )
}

/** The workspace's play mode; null outside the workspace. */
export const PlayModeContext = createContext<PlayMode | null>(null)

export function usePlayModeContext(): PlayMode | null {
  return useContext(PlayModeContext)
}

/** What the canvas shows and lights during play. */
export interface PlayHighlight {
  kind: PlayKind
  /** Connections lit in the accent: the one travelled (path) or the step's route (lesson). */
  current: ReadonlySet<string>
  /** The current step's components (path mode: its two ends). */
  lit: ReadonlySet<string>
  /** Components reached earlier in the flow (path mode). */
  visited: ReadonlySet<string>
  /** Nodes and edges shown; everything else is hidden. */
  shown: ReadonlySet<string>
  /** Nodes and edges that appear at this step (they animate in). */
  fresh: ReadonlySet<string>
  /** Changes when the step's animations should run again. */
  replay: number
}

/** Zones holding the given nodes, at any depth. */
function zonesAround(nodes: readonly CanvasNode[], ids: ReadonlySet<string>): Set<string> {
  const parentOf = new Map(nodes.map((node) => [node.id, node.parentId]))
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

/** The request path at a step: what has been reached so far is shown. */
function pathHighlight(play: PlayMode, session: PlaySession): PlayHighlight {
  const { flow, step, stepIndex } = play
  const empty = new Set<string>()
  if (!flow || !step) {
    return { kind: "path", current: empty, lit: empty, visited: empty, shown: empty, fresh: empty, replay: play.replayCount }
  }
  const visited = new Set<string>([flow.entryId])
  for (const earlier of flow.steps.slice(0, stepIndex)) {
    visited.add(earlier.source)
    visited.add(earlier.target)
  }
  const components = new Set([...visited, step.source, step.target])
  const fresh = new Set<string>([step.edgeId])
  if (!visited.has(step.target)) fresh.add(step.target)
  if (!visited.has(step.source)) fresh.add(step.source)
  // A zone appears with the first component inside it.
  const zonesBefore = zonesAround(session.nodes, visited)
  const zones = zonesAround(session.nodes, components)
  for (const zone of zones) if (!zonesBefore.has(zone)) fresh.add(zone)
  const shown = new Set<string>([
    ...components,
    ...zones,
    ...flow.steps.slice(0, stepIndex + 1).map((earlier) => earlier.edgeId),
  ])
  return {
    kind: "path",
    current: new Set([step.edgeId]),
    lit: new Set([step.source, step.target]),
    visited,
    shown,
    fresh,
    replay: play.replayCount,
  }
}

/** The lesson at a step: everything added so far is shown. */
function lessonHighlight(play: PlayMode): PlayHighlight {
  const empty = new Set<string>()
  const { lesson, stepIndex } = play
  if (!lesson) {
    return { kind: "lesson", current: empty, lit: empty, visited: empty, shown: empty, fresh: empty, replay: play.replayCount }
  }
  const { shown, fresh } = lessonFrameAt(lesson, stepIndex)
  const path = lesson.steps[stepIndex]?.path ?? []
  return {
    kind: "lesson",
    current: new Set(path),
    lit: fresh,
    visited: empty,
    shown,
    fresh,
    replay: play.replayCount,
  }
}

/** The highlight of the current step (null when not playing). */
export function playHighlightOf(play: PlayMode | null): PlayHighlight | null {
  if (!play?.session) return null
  return play.session.kind === "lesson" ? lessonHighlight(play) : pathHighlight(play, play.session)
}

/** The current step's highlight, for the canvas items (null when not playing). */
export const PlayHighlightContext = createContext<PlayHighlight | null>(null)

export function usePlayHighlight(): PlayHighlight | null {
  return useContext(PlayHighlightContext)
}
