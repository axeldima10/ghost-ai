"use client"

import { useCallback, useEffect, useState } from "react"

import { ApiError, requestApi, requestFailure, UnexpectedResponseError } from "@/lib/api-client"
import {
  isAiEffort,
  isAiProvider,
  type AiConnectionChanges,
  type AiConnectionView,
  type AiEffort,
  type AiProvider,
  type AiRunChoice,
} from "@/lib/ai-providers"

// The signed-in user's AI connection (spec 45), read and changed through
// `/api/ai/connection`. The key is sent once, on save, and never read back.

export type AiConnectionState =
  | { status: "loading" }
  /** Loaded: the connection, or null when the user has none. */
  | { status: "ready"; connection: AiConnectionView | null }
  /** Could not be loaded; runs are still refused by the server without one. */
  | { status: "error" }

/** What "Test and save" sends. `apiKey` absent keeps the stored key. */
export interface AiConnectionDraft {
  provider: AiProvider
  modelId: string
  /** The default effort; null for Medium where the model has it. */
  effort?: AiEffort | null
  baseUrl?: string
  apiKey?: string
}

/**
 * Why saving failed: an API error code (`aiSettings.errors.*`), `network`
 * or `unknown`.
 */
export type AiConnectionSaveFailure = string

function readView(data: unknown): AiConnectionView | null {
  if (typeof data !== "object" || data === null || !("connection" in data)) {
    throw new UnexpectedResponseError()
  }
  const value = data.connection
  if (value === null) return null
  if (
    typeof value === "object" &&
    "provider" in value &&
    isAiProvider(value.provider) &&
    "modelId" in value &&
    typeof value.modelId === "string" &&
    "keyHint" in value &&
    typeof value.keyHint === "string" &&
    "verifiedAt" in value &&
    typeof value.verifiedAt === "string" &&
    "baseUrl" in value &&
    (value.baseUrl === null || typeof value.baseUrl === "string") &&
    "models" in value &&
    Array.isArray(value.models) &&
    value.models.every((id: unknown) => typeof id === "string") &&
    "effort" in value &&
    (value.effort === null || isAiEffort(value.effort))
  ) {
    return {
      provider: value.provider,
      modelId: value.modelId,
      models: value.models as string[],
      effort: value.effort,
      baseUrl: value.baseUrl,
      keyHint: value.keyHint,
      verifiedAt: value.verifiedAt,
    }
  }
  throw new UnexpectedResponseError()
}

function failureOf(error: unknown): AiConnectionSaveFailure {
  if (error instanceof ApiError) return error.message
  return requestFailure(error) === "network" ? "network" : "unknown"
}

export interface AiConnectionApi {
  state: AiConnectionState
  /** Tests and saves; resolves with a failure code, or null once saved. */
  save: (draft: AiConnectionDraft) => Promise<AiConnectionSaveFailure | null>
  /**
   * Changes the defaults or the saved OpenAI-compatible model IDs without a
   * test (spec 45a); resolves with a failure code, or null once saved.
   */
  update: (changes: AiConnectionChanges) => Promise<AiConnectionSaveFailure | null>
  /** A run started with this choice: the server made it the defaults, so does the view. */
  applyRunDefaults: (choice: AiRunChoice) => void
  /** Removes the connection; resolves with false when it failed. */
  remove: () => Promise<boolean>
  /** The server answered `ai_not_connected`: show the user as not connected. */
  markDisconnected: () => void
}

export function useAiConnectionApi(): AiConnectionApi {
  const [state, setState] = useState<AiConnectionState>({ status: "loading" })

  useEffect(() => {
    let isCurrent = true
    requestApi("/api/ai/connection", { method: "GET" })
      .then((data) => {
        if (isCurrent) setState({ status: "ready", connection: readView(data) })
      })
      .catch(() => {
        if (isCurrent) setState({ status: "error" })
      })
    return () => {
      isCurrent = false
    }
  }, [])

  const save = useCallback(async (draft: AiConnectionDraft) => {
    try {
      const data = await requestApi("/api/ai/connection", { method: "PUT", body: draft })
      setState({ status: "ready", connection: readView(data) })
      return null
    } catch (error) {
      return failureOf(error)
    }
  }, [])

  const update = useCallback(async (changes: AiConnectionChanges) => {
    try {
      const data = await requestApi("/api/ai/connection", { method: "PATCH", body: changes })
      setState({ status: "ready", connection: readView(data) })
      return null
    } catch (error) {
      return failureOf(error)
    }
  }, [])

  const applyRunDefaults = useCallback((choice: AiRunChoice) => {
    setState((current) =>
      current.status === "ready" && current.connection
        ? {
            status: "ready",
            connection: { ...current.connection, modelId: choice.modelId, effort: choice.effort },
          }
        : current,
    )
  }, [])

  const remove = useCallback(async () => {
    try {
      await requestApi("/api/ai/connection", { method: "DELETE" })
      setState({ status: "ready", connection: null })
      return true
    } catch {
      return false
    }
  }, [])

  const markDisconnected = useCallback(
    () => setState({ status: "ready", connection: null }),
    [],
  )

  return { state, save, update, applyRunDefaults, remove, markDisconnected }
}
