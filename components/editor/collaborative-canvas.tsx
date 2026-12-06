"use client"

import { useCallback, useEffect, useImperativeHandle, useRef, type Ref } from "react"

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
import {
  instantiateTemplate,
  type CanvasTemplate,
} from "@/components/editor/starter-templates"
import { useCanvasAutosave, type SaveStatus } from "@/hooks/use-canvas-autosave"
import { useReplaceCanvas } from "@/hooks/use-replace-canvas"
import { useSavedCanvasLoader } from "@/hooks/use-saved-canvas-loader"
import { toCanvasSnapshot } from "@/lib/canvas-snapshot"
import type { CanvasEdge, CanvasNode, CanvasSnapshot } from "@/types/canvas"

/** Imperative controls for the shared canvas, used by the editor chrome. */
export interface CollaborativeCanvasHandle {
  /** Replaces every node and edge on the canvas with the template's. */
  loadTemplate: (template: CanvasTemplate) => void
  /** Saves the canvas now instead of waiting for autosave. */
  saveNow: () => void
  /**
   * The current nodes and edges (persisted fields only), or null while the
   * saved canvas is still being checked.
   */
  getSnapshot: () => CanvasSnapshot | null
}

interface CollaborativeCanvasProps {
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

  const replaceCanvas = useReplaceCanvas(flow)
  const nodes = flow.nodes ?? []
  const edges = flow.edges ?? []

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

  // UI adapter for the editor chrome; the write itself is `replaceCanvas`.
  useImperativeHandle(ref, () => ({
    loadTemplate(template) {
      const { nodes, edges } = instantiateTemplate(template)
      replaceCanvas(nodes, edges)
      viewRef.current?.fitView()
    },
    saveNow() {
      if (!isCheckingSavedCanvas) autosave.saveNow()
    },
    getSnapshot() {
      return isCheckingSavedCanvas ? null : toCanvasSnapshot(nodes, edges)
    },
  }))

  return (
    <CanvasView
      ref={viewRef}
      nodes={flow.nodes}
      edges={flow.edges}
      onNodesChange={flow.onNodesChange}
      onEdgesChange={flow.onEdgesChange}
      onDelete={flow.onDelete}
      batch={batch}
      history={{ undo, redo, canUndo, canRedo }}
      onCursorMove={(cursor) => updateMyPresence({ cursor })}
    >
      <LiveCursors />
      <AiStatusFeed />
    </CanvasView>
  )
}
