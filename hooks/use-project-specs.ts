"use client"

import { useEffect, useState } from "react"

import { requestApi } from "@/lib/api-client"
import { projectSpecsUrl } from "@/lib/spec-routes"
import type { ProjectSpecSummary } from "@/types/spec"

export interface ProjectSpecs {
  /** Newest first; kept from the last successful load while reloading. */
  specs: ProjectSpecSummary[]
  isLoading: boolean
  /** Message from the last failed load. */
  error: string | null
  reload: () => void
}

function isSpecSummary(value: unknown): value is ProjectSpecSummary {
  if (typeof value !== "object" || value === null) return false
  const record = value as Record<string, unknown>
  return (
    typeof record.id === "string" &&
    typeof record.fileName === "string" &&
    typeof record.createdAt === "string" &&
    !Number.isNaN(Date.parse(record.createdAt))
  )
}

function readSpecList(data: unknown): ProjectSpecSummary[] {
  if (typeof data === "object" && data !== null) {
    const { specs } = data as Record<string, unknown>
    if (Array.isArray(specs) && specs.every(isSpecSummary)) return specs
  }
  throw new Error("Unexpected response from the server")
}

interface LoadResult {
  /** The load request this result answers. */
  request: string
  specs: ProjectSpecSummary[]
  error: string | null
}

/**
 * The project's generated specs, loaded on mount, on `reload` and whenever
 * `refreshKey` changes (set to a spec run's ID when it ends).
 */
export function useProjectSpecs(
  projectId: string,
  refreshKey: string | null = null,
): ProjectSpecs {
  const [reloads, setReloads] = useState(0)
  const request = `${refreshKey}:${reloads}`
  const [result, setResult] = useState<LoadResult | null>(null)

  useEffect(() => {
    let isCurrent = true
    requestApi(projectSpecsUrl(projectId), { method: "GET" }).then(
      (data) => {
        if (!isCurrent) return
        try {
          setResult({ request, specs: readSpecList(data), error: null })
        } catch (parseError) {
          setResult((previous) => failedResult(request, previous, parseError))
        }
      },
      (loadError: unknown) => {
        if (!isCurrent) return
        setResult((previous) => failedResult(request, previous, loadError))
      },
    )
    return () => {
      isCurrent = false
    }
  }, [projectId, request])

  return {
    specs: result?.specs ?? [],
    isLoading: result?.request !== request,
    error: result?.request === request ? result.error : null,
    reload: () => setReloads((count) => count + 1),
  }
}

function failedResult(
  request: string,
  previous: LoadResult | null,
  error: unknown,
): LoadResult {
  return {
    request,
    specs: previous?.specs ?? [],
    error: error instanceof Error ? error.message : "Could not load specs",
  }
}
