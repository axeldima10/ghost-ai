"use client"

import { useEffect, useState } from "react"

import { requestApi } from "@/lib/api-client"
import { parseCanvasSnapshot } from "@/lib/canvas-snapshot"
import { readCollaboratorList } from "@/lib/collaborator-response"
import type { CanvasSnapshot } from "@/types/canvas"
import type { Collaborator } from "@/types/collaborator"

/** Loading, then the value (null = nothing to show), or a failure. */
export type Loadable<T> =
  | { status: "loading" }
  | { status: "ready"; value: T }
  | { status: "error" }

export interface ProjectPreview {
  /** The saved canvas; null when the project was never saved. */
  canvas: Loadable<CanvasSnapshot | null>
  collaborators: Loadable<Collaborator[]>
}

/** Reads `{ canvas }` from the canvas route; null when nothing was saved. */
function readSavedCanvas(data: unknown): CanvasSnapshot | null {
  if (typeof data === "object" && data !== null && "canvas" in data) {
    if (data.canvas === null) return null
    const snapshot = parseCanvasSnapshot(data.canvas)
    if (snapshot) return snapshot
  }
  throw new Error("Unexpected canvas response")
}

/**
 * A recent project card's data, read through the existing routes: the saved
 * canvas snapshot (`GET /api/projects/[id]/canvas`) for the thumbnail and the
 * collaborator list (`GET /api/projects/[id]/collaborators`) for the avatars.
 * Nothing is cached or stored; a failed part shows a fallback.
 */
export function useProjectPreview(projectId: string): ProjectPreview {
  const [canvas, setCanvas] = useState<ProjectPreview["canvas"]>({
    status: "loading",
  })
  const [collaborators, setCollaborators] = useState<
    ProjectPreview["collaborators"]
  >({ status: "loading" })

  useEffect(() => {
    let isCurrent = true
    const base = `/api/projects/${encodeURIComponent(projectId)}`

    requestApi(`${base}/canvas`, { method: "GET" })
      .then((data) => {
        const value = readSavedCanvas(data)
        if (isCurrent) setCanvas({ status: "ready", value })
      })
      .catch(() => {
        if (isCurrent) setCanvas({ status: "error" })
      })

    requestApi(`${base}/collaborators`, { method: "GET" })
      .then((data) => {
        const { collaborators } = readCollaboratorList(data)
        if (isCurrent) setCollaborators({ status: "ready", value: collaborators })
      })
      .catch(() => {
        if (isCurrent) setCollaborators({ status: "error" })
      })

    return () => {
      isCurrent = false
    }
  }, [projectId])

  return { canvas, collaborators }
}
