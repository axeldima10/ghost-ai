"use client"

import { useEffect, useRef, useState } from "react"

import { useRoom } from "@liveblocks/react"

import { requestApi } from "@/lib/api-client"
import { parseCanvasSnapshot, toCanvasSnapshot } from "@/lib/canvas-snapshot"
import type { CanvasEdge, CanvasNode } from "@/types/canvas"

/**
 * `checking` while the saved canvas is fetched, `ready` once it is loaded or
 * skipped, `error` when it could not be fetched.
 */
export type SavedCanvasLoadState = "checking" | "ready" | "error"

export interface SavedCanvasLoad {
  state: SavedCanvasLoadState
  /**
   * Once `ready`: JSON (`toCanvasSnapshot`) of the canvas known to match the
   * saved copy, or null when the room holds edits that may not be saved yet
   * (someone drew while the saved canvas was being fetched).
   */
  persistedJson: string | null
}

interface SavedCanvasLoaderOptions {
  projectId: string
  nodes: readonly CanvasNode[]
  edges: readonly CanvasEdge[]
  /** Writes the saved canvas into the room (see `useReplaceCanvas`). */
  replaceCanvas: (nodes: CanvasNode[], edges: CanvasEdge[]) => void
}

/**
 * Loads the project's saved canvas into the Liveblocks room when the editor
 * opens, but only if the room is empty. A room that already has nodes or
 * edges is live collaboration and is never overwritten. Runs once per mount.
 */
export function useSavedCanvasLoader({
  projectId,
  nodes,
  edges,
  replaceCanvas,
}: SavedCanvasLoaderOptions): SavedCanvasLoad {
  const room = useRoom()
  const isRoomEmpty = nodes.length === 0 && edges.length === 0
  // A room with content at mount is live collaboration, taken as saved.
  const [load, setLoad] = useState<SavedCanvasLoad>(() =>
    isRoomEmpty
      ? { state: "checking", persistedJson: null }
      : {
          state: "ready",
          persistedJson: JSON.stringify(toCanvasSnapshot(nodes, edges)),
        },
  )

  const latestRef = useRef({ isRoomEmpty, replaceCanvas })
  useEffect(() => {
    latestRef.current = { isRoomEmpty, replaceCanvas }
  }, [isRoomEmpty, replaceCanvas])

  const initialStateRef = useRef(load.state)
  useEffect(() => {
    if (initialStateRef.current !== "checking") return
    let isCancelled = false

    async function load() {
      try {
        const data = await requestApi(`/api/projects/${projectId}/canvas`, {
          method: "GET",
        })
        if (isCancelled) return
        const canvas =
          typeof data === "object" && data !== null && "canvas" in data
            ? parseCanvasSnapshot(data.canvas)
            : null
        // Someone may have drawn while the request was in flight: keep their
        // edits and report nothing as saved, so autosave writes them.
        if (!latestRef.current.isRoomEmpty) {
          setLoad({ state: "ready", persistedJson: null })
          return
        }
        if (canvas) {
          latestRef.current.replaceCanvas(canvas.nodes, canvas.edges)
          // Loading is not an edit: it should not be undoable.
          room.history.clear()
        }
        const persisted = canvas ?? { nodes: [], edges: [] }
        setLoad({
          state: "ready",
          persistedJson: JSON.stringify(
            toCanvasSnapshot(persisted.nodes, persisted.edges),
          ),
        })
      } catch (error) {
        if (isCancelled) return
        console.error("Loading the saved canvas failed", error)
        setLoad({ state: "error", persistedJson: null })
      }
    }

    void load()
    return () => {
      isCancelled = true
    }
  }, [projectId, room])

  return load
}
