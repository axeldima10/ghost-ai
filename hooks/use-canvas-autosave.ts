"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { useAuth } from "@clerk/nextjs"

import { ApiError, requestApi } from "@/lib/api-client"
import { toCanvasSnapshot } from "@/lib/canvas-snapshot"
import type { CanvasEdge, CanvasNode, CanvasSnapshot } from "@/types/canvas"

/** How long the canvas must stay unchanged before it is saved. */
const AUTOSAVE_DEBOUNCE_MS = 1500

/** `idle` until the first change; `saving` covers both the wait and the request. */
export type SaveStatus = "idle" | "saving" | "saved" | "error"

interface PendingSave {
  json: string
  snapshot: CanvasSnapshot
}

interface CanvasAutosaveOptions {
  projectId: string
  nodes: readonly CanvasNode[]
  edges: readonly CanvasEdge[]
  /**
   * Whether changes are saved automatically. Keep false until the saved
   * canvas has been loaded (or skipped), so an empty room never overwrites
   * it. A successful manual save enables autosave too.
   */
  enabled: boolean
  /**
   * JSON (`toCanvasSnapshot`) of the canvas known to be saved when autosave
   * starts; that canvas is not written back. Null when unknown: the current
   * canvas is then saved.
   */
  persistedJson: string | null
}

export interface CanvasAutosave {
  status: SaveStatus
  /** Saves the current canvas now, skipping the debounce. */
  saveNow: () => void
}

/**
 * Saves the canvas through `PUT /api/projects/[projectId]/canvas` a short
 * while after it stops changing. Only one save runs at a time; changes made
 * during a save are sent once it finishes, so saves never land out of order.
 */
export function useCanvasAutosave({
  projectId,
  nodes,
  edges,
  enabled,
  persistedJson,
}: CanvasAutosaveOptions): CanvasAutosave {
  const { getToken } = useAuth()
  const [status, setStatus] = useState<SaveStatus>("idle")
  const [hasSaved, setHasSaved] = useState(false)
  const isActive = enabled || hasSaved

  const pending = useMemo<PendingSave>(() => {
    const snapshot = toCanvasSnapshot(nodes, edges)
    return { json: JSON.stringify(snapshot), snapshot }
  }, [nodes, edges])

  /** JSON of the last canvas saved (or taken as saved); null before any. */
  const lastSavedRef = useRef<string | null>(null)
  const isSavingRef = useRef(false)
  /** A save requested while another was running; sent when it finishes. */
  const queuedRef = useRef<PendingSave | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latestRef = useRef(pending)
  useEffect(() => {
    latestRef.current = pending
  }, [pending])

  const save = useCallback(
    async (next: PendingSave) => {
      if (isSavingRef.current) {
        queuedRef.current = next
        return
      }
      isSavingRef.current = true
      setStatus("saving")
      let current: PendingSave | null = next
      let failed = false
      while (current) {
        try {
          const request = { method: "PUT", body: current.snapshot } as const
          const url = `/api/projects/${projectId}/canvas`
          try {
            await requestApi(url, request)
          } catch (error) {
            // The session token lives about a minute and Clerk renews it in
            // the background; a save sent after the tab slept can carry an
            // expired one. Renew it and try once more.
            if (!(error instanceof ApiError) || error.status !== 401) throw error
            if (!(await getToken({ skipCache: true }))) throw error
            await requestApi(url, request)
          }
          lastSavedRef.current = current.json
          failed = false
          setHasSaved(true)
        } catch (error) {
          console.error("Canvas autosave failed", error)
          failed = true
        }
        // Send what changed during this save, unless it is already saved.
        const queued: PendingSave | null = queuedRef.current
        queuedRef.current = null
        current = queued && queued.json !== lastSavedRef.current ? queued : null
        // After a success, also send the latest canvas if it still differs,
        // even when its debounce is pending or it matches an older save. Not
        // after a failure, so a broken save is not retried in a loop.
        if (!current && !failed) {
          const latest = latestRef.current
          if (latest.json !== lastSavedRef.current) {
            if (timerRef.current) clearTimeout(timerRef.current)
            timerRef.current = null
            current = latest
          }
        }
      }
      isSavingRef.current = false
      setStatus(failed ? "error" : "saved")
    },
    [projectId, getToken],
  )

  // What the loader knows to be saved is not written back.
  const wasActiveRef = useRef(false)
  useEffect(() => {
    if (isActive && !wasActiveRef.current && lastSavedRef.current === null) {
      lastSavedRef.current = persistedJson
    }
    wasActiveRef.current = isActive
  }, [isActive, persistedJson])

  useEffect(() => {
    if (!isActive) return
    if (pending.json === lastSavedRef.current) {
      // Back to the saved canvas (e.g. an undo) before the debounce ran.
      if (!isSavingRef.current) {
        setStatus((current) => (current === "idle" ? "idle" : "saved"))
      }
      return
    }
    setStatus("saving")
    timerRef.current = setTimeout(() => {
      timerRef.current = null
      void save(pending)
    }, AUTOSAVE_DEBOUNCE_MS)
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [isActive, pending, save])

  // Leaving the editor mid-debounce still saves the last change.
  useEffect(
    () => () => {
      if (!wasActiveRef.current) return
      const latest = latestRef.current
      if (latest.json !== lastSavedRef.current) void save(latest)
    },
    [save],
  )

  const saveNow = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = null
    void save(latestRef.current)
  }, [save])

  return { status, saveNow }
}
