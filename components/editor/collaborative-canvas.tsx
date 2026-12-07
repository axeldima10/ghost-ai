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
import { useAppendCanvas } from "@/hooks/use-append-canvas"
import { useCanvasAutosave, type SaveStatus } from "@/hooks/use-canvas-autosave"
import { useReplaceCanvas } from "@/hooks/use-replace-canvas"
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
  const appendCanvas = useAppendCanvas(flow)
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

  // UI adapter for the editor chrome; the writes are `replaceCanvas` and
  // `appendCanvas`.
  useImperativeHandle(ref, () => ({
    importTemplate(template, diagram, mode) {
      if (mode === "replace") {
        const copy = instantiateTemplate(template, diagram)
        replaceCanvas(copy.nodes, copy.edges)
      } else {
        const copy = instantiateTemplate(template, placeBeside(nodes, diagram))
        appendCanvas(copy.nodes, copy.edges)
      }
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
