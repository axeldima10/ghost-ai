"use client"

import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  type ReactNode,
  type Ref,
} from "react"

import {
  useCanRedo,
  useCanUndo,
  useRedo,
  useRoom,
  useUndo,
  useUpdateMyPresence,
} from "@liveblocks/react"
import { useLiveblocksFlow } from "@liveblocks/react-flow"

import {
  CanvasView,
  type CanvasViewHandle,
} from "@/components/editor/canvas-view"
import { AiStatusFeed } from "@/components/editor/ai-status-feed"
import { LiveCursors } from "@/components/editor/live-cursors"
import { DesignCanvasSync } from "@/components/editor/project-designs"
import { useAppendCanvas } from "@/hooks/use-append-canvas"
import { useCanvasAutosave, type SaveStatus } from "@/hooks/use-canvas-autosave"
import { usePlayModeContext } from "@/hooks/use-play-mode"
import { computeFlows } from "@/lib/canvas-flows"
import { hasLesson } from "@/lib/lessons"
import type { FlowCaptureSource } from "@/lib/flow-video-capture"
import { useReplaceCanvas } from "@/hooks/use-replace-canvas"
import type { CanvasExportOptions } from "@/lib/canvas-export"
import type { ComponentPlacement } from "@/lib/component-library"
import { useSavedCanvasLoader } from "@/hooks/use-saved-canvas-loader"
import { toCanvasSnapshot } from "@/lib/canvas-snapshot"
import {
  instantiateTemplate,
  placeBeside,
  type CanvasTemplate,
} from "@/lib/starter-templates"
import type { CanvasEdge, CanvasNode, CanvasSnapshot } from "@/types/canvas"

/** How a starter template is imported: over the canvas or next to it. */
export type TemplateImportMode = "replace" | "append"

/** Imperative controls for the shared canvas, used by the editor chrome. */
export interface CollaborativeCanvasHandle {
  /**
   * Imports a starter template as one undo step, with fresh IDs: `replace`
   * clears the canvas first, `append` places it to the right of what is
   * there. `diagram` is the template in the user's language.
   */
  importTemplate: (
    template: CanvasTemplate,
    diagram: CanvasSnapshot,
    mode: TemplateImportMode,
  ) => void
  /** Saves the canvas now instead of waiting for autosave. */
  saveNow: () => void
  /**
   * The current nodes and edges (persisted fields only), or null while the
   * saved canvas is still being checked.
   */
  getSnapshot: () => CanvasSnapshot | null
  /** Undoes the last change in the room (the "Template added — Undo" toast). */
  undo: () => void
  /** Places a catalog component at the center of the view (command palette). */
  placeComponent: (placement: ComponentPlacement) => void
  /** Places an empty zone at the center of the view. */
  placeZone: () => void
  /** Places an empty note at the center of the view. */
  placeNote: () => void
  /** The whole canvas as an image (data URL); null when empty or not rendered. */
  exportImage: (options: CanvasExportOptions) => Promise<string | null>
  /**
   * The canvas as rendered (nodes with their measured sizes), for play mode
   * and the animated export (spec 47); null while the saved canvas is being
   * checked.
   */
  getRenderedCanvas: () => { nodes: CanvasNode[]; edges: CanvasEdge[] } | null
  /** The rendered viewport, boxes and paths for the animated export. */
  captureFlowSource: () => FlowCaptureSource | null
}

/** Changes while playing: the canvas is read-only. */
function ignoreChanges() {}

interface CollaborativeCanvasProps {
  /** Overlays inside the canvas (play mode's caption and packet). */
  children?: ReactNode
  /** The project ID, which is also the Liveblocks room ID. */
  projectId: string
  ref?: Ref<CollaborativeCanvasHandle>
  /** Called whenever the save status changes; null while saving is blocked. */
  onSaveStatusChange?: (status: SaveStatus | null) => void
}

/**
 * The canvas, with nodes and edges synced through Liveblocks Storage, live
 * cursors and the shared AI status pill. Loads the
 * saved canvas into an empty room and autosaves changes to Vercel Blob.
 */
export function CollaborativeCanvas({
  children,
  projectId,
  ref,
  onSaveStatusChange,
}: CollaborativeCanvasProps) {
  const flow = useLiveblocksFlow<CanvasNode, CanvasEdge>({
    suspense: true,
    nodes: { initial: [] },
    edges: { initial: [] },
  })
  const undo = useUndo()
  const redo = useRedo()
  const canUndo = useCanUndo()
  const canRedo = useCanRedo()
  const viewRef = useRef<CanvasViewHandle>(null)
  const updateMyPresence = useUpdateMyPresence()
  const room = useRoom()
  // One undo step for writes that touch nodes and edges together.
  const batch = useCallback((write: () => void) => room.batch(write), [room])

  // Play mode (spec 47): the canvas shows the copy taken when play started,
  // read-only; nothing goes to the room until play ends.
  const play = usePlayModeContext()
  const session = play?.session ?? null
  const isPlayingRef = useRef(false)
  useEffect(() => {
    isPlayingRef.current = session !== null
  })

  const replaceCanvas = useReplaceCanvas(flow)
  const appendCanvas = useAppendCanvas(flow)
  const nodes = useMemo(() => flow.nodes ?? [], [flow.nodes])
  const edges = useMemo(() => flow.edges ?? [], [flow.edges])

  const savedCanvas = useSavedCanvasLoader({
    projectId,
    nodes,
    edges,
    replaceCanvas,
  })
  const autosave = useCanvasAutosave({
    projectId,
    nodes,
    edges,
    enabled: savedCanvas.state === "ready",
    persistedJson: savedCanvas.persistedJson,
  })
  // While the saved canvas is being fetched the room may still be empty, so
  // even a manual save could overwrite it.
  const isCheckingSavedCanvas = savedCanvas.state === "checking"
  // A failed load pauses autosave (it could overwrite the saved canvas)
  // until the user saves by hand.
  const saveStatus: SaveStatus =
    autosave.status === "idle" && savedCanvas.state === "error"
      ? "error"
      : autosave.status

  useEffect(() => {
    onSaveStatusChange?.(isCheckingSavedCanvas ? null : saveStatus)
  }, [onSaveStatusChange, isCheckingSavedCanvas, saveStatus])

  // What there is to play, for the Play button: a request path, a lesson.
  const hasFlow = useMemo(
    () => !isCheckingSavedCanvas && computeFlows(nodes, edges).length > 0,
    [isCheckingSavedCanvas, nodes, edges],
  )
  const hasLessonToPlay = useMemo(
    () => !isCheckingSavedCanvas && hasLesson(nodes, edges),
    [isCheckingSavedCanvas, nodes, edges],
  )
  const setAvailability = play?.setAvailability
  useEffect(() => {
    setAvailability?.({ flows: hasFlow, lessons: hasLessonToPlay })
  }, [setAvailability, hasFlow, hasLessonToPlay])

  // IDs of an imported template's nodes still waiting to reach the rendered
  // flow. Fitting before they arrive would frame the previous canvas.
  const pendingFitIds = useRef<string[] | null>(null)
  useEffect(() => {
    const pending = pendingFitIds.current
    if (!pending || !flow.nodes) return
    const rendered = new Set(flow.nodes.map((node) => node.id))
    if (!pending.every((id) => rendered.has(id))) return
    pendingFitIds.current = null
    viewRef.current?.fitView()
  }, [flow.nodes])

  function fitViewAfterImport(importedNodes: CanvasNode[]) {
    if (importedNodes.length === 0) {
      viewRef.current?.fitView()
      return
    }
    pendingFitIds.current = importedNodes.map((node) => node.id)
  }

  // UI adapter for the editor chrome; the writes are `replaceCanvas` and
  // `appendCanvas`.
  useImperativeHandle(ref, () => ({
    importTemplate(template, diagram, mode) {
      if (isPlayingRef.current) return
      if (mode === "replace") {
        const copy = instantiateTemplate(template, diagram)
        replaceCanvas(copy.nodes, copy.edges)
        fitViewAfterImport(copy.nodes)
      } else {
        const copy = instantiateTemplate(template, placeBeside(nodes, diagram))
        appendCanvas(copy.nodes, copy.edges)
        fitViewAfterImport(copy.nodes)
      }
    },
    saveNow() {
      if (!isCheckingSavedCanvas) autosave.saveNow()
    },
    getSnapshot() {
      return isCheckingSavedCanvas ? null : toCanvasSnapshot(nodes, edges)
    },
    undo,
    placeComponent: (placement) => {
      if (!isPlayingRef.current) viewRef.current?.placeComponent(placement)
    },
    placeZone: () => {
      if (!isPlayingRef.current) viewRef.current?.placeZone()
    },
    placeNote: () => {
      if (!isPlayingRef.current) viewRef.current?.placeNote()
    },
    exportImage: async (options) => (await viewRef.current?.exportImage(options)) ?? null,
    getRenderedCanvas: () => (isCheckingSavedCanvas ? null : { nodes, edges }),
    captureFlowSource: () => viewRef.current?.captureFlowSource() ?? null,
  }))

  return (
    <CanvasView
      ref={viewRef}
      nodes={session ? session.nodes : flow.nodes}
      edges={session ? session.edges : flow.edges}
      onNodesChange={session && play ? play.applyMeasurements : flow.onNodesChange}
      onEdgesChange={session ? ignoreChanges : flow.onEdgesChange}
      onDelete={session ? ignoreChanges : flow.onDelete}
      batch={batch}
      history={{ undo, redo, canUndo, canRedo }}
      onCursorMove={(cursor) => updateMyPresence({ cursor })}
      showEmptyHint={!isCheckingSavedCanvas && nodes.length === 0}
    >
      <LiveCursors />
      <AiStatusFeed />
      {/* Low-level designs (spec 53) read the room's canvas, never play's copy. */}
      {isCheckingSavedCanvas ? null : <DesignCanvasSync nodes={nodes} edges={edges} />}
      {children}
    </CanvasView>
  )
}
