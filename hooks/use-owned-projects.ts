"use client"

import { useEffect, useState } from "react"

import { requestApi } from "@/lib/api-client"
import type { ProjectSummary } from "@/types/project"

/** The project list from `GET /api/projects`, keeping only well-formed entries. */
function readProjects(data: unknown): ProjectSummary[] {
  if (typeof data !== "object" || data === null || !("projects" in data)) return []
  const { projects } = data
  if (!Array.isArray(projects)) return []
  return projects.flatMap((item: unknown) => {
    if (typeof item !== "object" || item === null) return []
    const { id, name, updatedAt } = item as Record<string, unknown>
    if (typeof id !== "string" || typeof name !== "string") return []
    const date =
      typeof updatedAt === "string" ? updatedAt : new Date(0).toISOString()
    return [{ id, name, updatedAt: date }]
  })
}

/**
 * The signed-in user's own projects, loaded when `enabled` turns true (the
 * workspace's command palette opens; spec 43). Empty until loaded or when the
 * request fails: the palette simply shows no recent projects then.
 */
export function useOwnedProjects(enabled: boolean): ProjectSummary[] {
  const [projects, setProjects] = useState<ProjectSummary[]>([])

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    requestApi("/api/projects", { method: "GET" })
      .then((data) => {
        if (!cancelled) setProjects(readProjects(data))
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [enabled])

  return projects
}
