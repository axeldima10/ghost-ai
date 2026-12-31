"use client"

import { useEffect, useState } from "react"

import { requestApi, UnexpectedResponseError } from "@/lib/api-client"
import { designFlowsUrl, designUrl, projectDesignsUrl } from "@/lib/lld/routes"
import {
  isDesignType,
  parseDesignBasis,
  parseStoredDesign,
  parseStoredFlowSet,
  type ComponentDesignDoc,
  type DesignFlowSet,
} from "@/lib/lld/schema"
import type { DesignList, DesignSummary } from "@/types/designs"

// The project's low-level designs as listed (spec 53), loaded on mount, on
// `reload` and whenever `refreshKey` changes (a run ending, a design saved by
// anyone in the room).

export interface ProjectDesignList {
  list: DesignList
  isLoading: boolean
  hasError: boolean
  reload: () => void
}

const EMPTY: DesignList = { components: [], flows: null }

function readSummary(value: unknown): DesignSummary | null {
  if (typeof value !== "object" || value === null) return null
  const record = value as Record<string, unknown>
  if (
    typeof record.nodeId !== "string" ||
    typeof record.designId !== "string" ||
    !isDesignType(record.designType) ||
    typeof record.basisHash !== "string" ||
    typeof record.createdAt !== "string" ||
    Number.isNaN(Date.parse(record.createdAt))
  ) {
    return null
  }
  return {
    nodeId: record.nodeId,
    designId: record.designId,
    designType: record.designType,
    basis: parseDesignBasis(record.basis),
    basisHash: record.basisHash,
    createdAt: record.createdAt,
  }
}

function readList(data: unknown): DesignList {
  if (typeof data !== "object" || data === null) throw new UnexpectedResponseError()
  const { components, flows } = data as Record<string, unknown>
  if (!Array.isArray(components)) throw new UnexpectedResponseError()
  const summaries = components.map(readSummary)
  if (summaries.some((item) => item === null)) throw new UnexpectedResponseError()
  let flowMeta: DesignList["flows"] = null
  if (typeof flows === "object" && flows !== null) {
    const f = flows as Record<string, unknown>
    if (typeof f.setId === "string" && typeof f.flowCount === "number" && typeof f.createdAt === "string") {
      flowMeta = { setId: f.setId, flowCount: f.flowCount, createdAt: f.createdAt }
    }
  }
  return { components: summaries as DesignSummary[], flows: flowMeta }
}

interface LoadResult {
  request: string
  list: DesignList
  failed: boolean
}

export function useProjectDesignList(projectId: string, refreshKey: string): ProjectDesignList {
  const [reloads, setReloads] = useState(0)
  const request = `${refreshKey}:${reloads}`
  const [result, setResult] = useState<LoadResult | null>(null)

  useEffect(() => {
    let isCurrent = true
    const fail = () => setResult((previous) => ({ request, list: previous?.list ?? EMPTY, failed: true }))
    requestApi(projectDesignsUrl(projectId), { method: "GET" }).then(
      (data) => {
        if (!isCurrent) return
        try {
          setResult({ request, list: readList(data), failed: false })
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
    list: result?.list ?? EMPTY,
    isLoading: result?.request !== request,
    hasError: result?.request === request && result.failed,
    reload: () => setReloads((count) => count + 1),
  }
}

export type LoadState<T> =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; value: T }

/** Loads a JSON document and validates it; a null `url` loads nothing. */
function useValidatedJson<T>(
  url: string | null,
  parse: (data: unknown) => T | null,
  retryKey: number,
): LoadState<T> {
  const [result, setResult] = useState<{ key: string; state: LoadState<T> } | null>(null)
  const key = `${url ?? ""}#${retryKey}`
  useEffect(() => {
    if (!url) return
    let isCurrent = true
    requestApi(url, { method: "GET" }).then(
      (data) => {
        if (!isCurrent) return
        const value = parse(data)
        setResult({ key, state: value === null ? { status: "error" } : { status: "ready", value } })
      },
      () => {
        if (isCurrent) setResult({ key, state: { status: "error" } })
      },
    )
    return () => {
      isCurrent = false
    }
  }, [url, key, parse])
  return result?.key === key ? result.state : { status: "loading" }
}

/** One stored design (the design view), loaded again when `designId` changes. */
export function useDesignDocument(
  projectId: string,
  designId: string | null,
): { state: LoadState<ComponentDesignDoc>; retry: () => void } {
  const [retries, setRetries] = useState(0)
  const state = useValidatedJson(designId ? designUrl(projectId, designId) : null, parseStoredDesign, retries)
  return { state, retry: () => setRetries((count) => count + 1) }
}

const EMPTY_FLOWS: DesignFlowSet = { version: 1, flows: [] }

/**
 * The project's latest flows, loaded again when the set changes (the set ID
 * in the query only makes each set its own request); empty without a set.
 */
export function useDesignFlows(projectId: string, setId: string | null): LoadState<DesignFlowSet> {
  const url = setId ? `${designFlowsUrl(projectId)}?set=${encodeURIComponent(setId)}` : null
  const state = useValidatedJson(url, parseStoredFlowSet, 0)
  return setId ? state : { status: "ready", value: EMPTY_FLOWS }
}
