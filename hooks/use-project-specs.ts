"use client"

import { useEffect, useState } from "react"

import { requestApi, UnexpectedResponseError } from "@/lib/api-client"
import { projectSpecsUrl } from "@/lib/spec-routes"
import type { ProjectSpecSummary } from "@/types/spec"

export interface ProjectSpecs {
  /** Newest first; kept from the last successful load while reloading. */
  specs: ProjectSpecSummary[]
  isLoading: boolean
  /** Whether the last load failed (the UI words it). */
  hasError: boolean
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
  throw new UnexpectedResponseError()
}

interface LoadResult {
  /** The load request this result answers. */
  request: string
  specs: ProjectSpecSummary[]
  failed: boolean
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
          setResult({ request, specs: readSpecList(data), failed: false })
        } catch {
          setResult((previous) => failedResult(request, previous))
        }
      },
      () => {
        if (!isCurrent) return
        setResult((previous) => failedResult(request, previous))
      },
    )
    return () => {
      isCurrent = false
    }
  }, [projectId, request])

  return {
    specs: result?.specs ?? [],
    isLoading: result?.request !== request,
    hasError: result?.request === request && result.failed,
    reload: () => setReloads((count) => count + 1),
  }
}

function failedResult(request: string, previous: LoadResult | null): LoadResult {
  return { request, specs: previous?.specs ?? [], failed: true }
}
