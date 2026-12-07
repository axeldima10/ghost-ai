"use client"

import { useState } from "react"

import { useRouter } from "next/navigation"

import { requestApi, requestFailure } from "@/lib/api-client"

/** Why a rename failed; the component words it (`editor.title.errors`). */
export type RenameFailure = "invalid" | "notOwner" | "notFound" | "network" | "generic"

function toRenameFailure(error: unknown): RenameFailure {
  switch (requestFailure(error)) {
    case 400:
      return "invalid"
    case 403:
      return "notOwner"
    case 404:
      return "notFound"
    case "network":
      return "network"
    default:
      return "generic"
  }
}

export interface ProjectRename {
  isSaving: boolean
  failure: RenameFailure | null
  clearFailure: () => void
  /** Renames the project; resolves to whether it worked. */
  rename: (name: string) => Promise<boolean>
}

/**
 * Inline rename of the open project (`PATCH /api/projects/[projectId]`),
 * then a server refresh so every place showing the name updates.
 */
export function useProjectRename(projectId: string): ProjectRename {
  const router = useRouter()
  const [isSaving, setIsSaving] = useState(false)
  const [failure, setFailure] = useState<RenameFailure | null>(null)

  async function rename(name: string): Promise<boolean> {
    const trimmed = name.trim()
    if (!trimmed) {
      setFailure("invalid")
      return false
    }
    setIsSaving(true)
    setFailure(null)
    try {
      await requestApi(`/api/projects/${encodeURIComponent(projectId)}`, {
        method: "PATCH",
        body: { name: trimmed },
      })
      router.refresh()
      return true
    } catch (error) {
      setFailure(toRenameFailure(error))
      return false
    } finally {
      setIsSaving(false)
    }
  }

  return {
    isSaving,
    failure,
    clearFailure: () => setFailure(null),
    rename,
  }
}
