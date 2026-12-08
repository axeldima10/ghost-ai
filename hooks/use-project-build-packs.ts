"use client"

import { useEffect, useState } from "react"

import { requestApi, UnexpectedResponseError } from "@/lib/api-client"
import { isBuildPackLayout } from "@/lib/build-pack-input"
import { projectBuildPacksUrl } from "@/lib/build-pack-routes"
import type { BuildPackSummary } from "@/types/build-pack"

export interface ProjectBuildPacks {
  /** Newest first; kept from the last successful load while reloading. */
  buildPacks: BuildPackSummary[]
  isLoading: boolean
  hasError: boolean
  reload: () => void
}

function isBuildPackSummary(value: unknown): value is BuildPackSummary {
  if (typeof value !== "object" || value === null) return false
  const record = value as Record<string, unknown>
  return (
    typeof record.id === "string" &&
    isBuildPackLayout(record.layout) &&
    typeof record.fileCount === "number" &&
    typeof record.fileName === "string" &&
    typeof record.createdAt === "string" &&
    !Number.isNaN(Date.parse(record.createdAt))
  )
}

function readList(data: unknown): BuildPackSummary[] {
  if (typeof data === "object" && data !== null) {
    const { buildPacks } = data as Record<string, unknown>
    if (Array.isArray(buildPacks) && buildPacks.every(isBuildPackSummary)) return buildPacks
  }
  throw new UnexpectedResponseError()
}

interface LoadResult {
  request: string
  buildPacks: BuildPackSummary[]
  failed: boolean
}

/**
 * The project's build packs (spec 46), loaded on mount, on `reload` and
 * whenever `refreshKey` changes (a build pack run's ID when it ends).
 */
export function useProjectBuildPacks(
  projectId: string,
  refreshKey: string | null = null,
): ProjectBuildPacks {
  const [reloads, setReloads] = useState(0)
  const request = `${refreshKey}:${reloads}`
  const [result, setResult] = useState<LoadResult | null>(null)

  useEffect(() => {
    let isCurrent = true
    const fail = () =>
      setResult((previous) => ({ request, buildPacks: previous?.buildPacks ?? [], failed: true }))
    requestApi(projectBuildPacksUrl(projectId), { method: "GET" }).then(
      (data) => {
        if (!isCurrent) return
        try {
          setResult({ request, buildPacks: readList(data), failed: false })
        } catch {
          fail()
        }
      },
      () => {
        if (isCurrent) fail()
      },
    )
    return () => {
      isCurrent = false
    }
  }, [projectId, request])

  return {
    buildPacks: result?.buildPacks ?? [],
    isLoading: result?.request !== request,
    hasError: result?.request === request && result.failed,
    reload: () => setReloads((count) => count + 1),
  }
}
