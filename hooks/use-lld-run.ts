"use client"

import { useCallback, useState } from "react"

import { useRealtimeRun } from "@trigger.dev/react-hooks"
import { useLocale, useTranslations } from "next-intl"

import { useAiConnection } from "@/components/shell/ai-connection-provider"
import { useAiStatusText } from "@/hooks/use-ai-status-text"
import { readRunId, readStatus, readToken } from "@/hooks/use-spec-run"
import { INVALID_MODEL } from "@/lib/ai-providers"
import { ApiError, requestApi, requestFailure } from "@/lib/api-client"
import { NOTHING_TO_DESIGN, TOO_MANY_COMPONENTS, type LldRunMode } from "@/lib/lld/input"
import type { generateLld } from "@/trigger/generate-lld"

// Starts low-level design runs (spec 53) and follows the current user's run
// with Trigger.dev Realtime, like `useBuildPackRun`. The route picks the
// components from the live canvas; the client only says which mode and
// which selection. Owned by `ProjectDesignsProvider`, so the properties
// panel, the design view, the Docs tab and the palette share one run.

type ActiveRun = {
  runId: string
  /** Null when no token could be issued: the run goes on unfollowed. */
  token: string | null
  /** The components the route chose. */
  nodeIds: string[]
}

export interface LldRunRequest {
  mode: LldRunMode
  nodeIds?: string[]
  instruction?: string
}

export interface LldRun {
  isRunning: boolean
  /** "Designing the URL store, 3 of 9…", in the user's language. */
  statusText: string | null
  error: string | null
  /** The components the followed run designs (empty when none is running). */
  runningNodeIds: string[]
  /** The followed run once it has ended, so lists reload. */
  endedRunId: string | null
  /** What the followed run designed, once it has succeeded. */
  ready: { runId: string; designed: string[]; failed: string[] } | null
  /** Starts a run; resolves null when it started, else why not (worded). */
  start: (request: LldRunRequest) => Promise<string | null>
}

function readNodeIds(data: unknown): string[] {
  if (typeof data === "object" && data !== null && "nodeIds" in data && Array.isArray(data.nodeIds)) {
    return data.nodeIds.filter((id): id is string => typeof id === "string")
  }
  return []
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []
}

export function useLldRun(projectId: string): LldRun {
  const t = useTranslations("designs.run")
  const tCommon = useTranslations()
  const locale = useLocale()
  const statusText = useAiStatusText()
  const { markDisconnected, choice, applyRunDefaults } = useAiConnection()
  const [activeRun, setActiveRun] = useState<ActiveRun | null>(null)
  const [isStarting, setIsStarting] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)

  const { run, error: realtimeError } = useRealtimeRun<typeof generateLld>(activeRun?.runId, {
    accessToken: activeRun?.token ?? undefined,
    enabled: activeRun?.token != null,
    id: activeRun ? `lld-run-${activeRun.runId}` : undefined,
  })

  const isFollowing = activeRun !== null && activeRun.token !== null
  const finishedRun = isFollowing && run?.id === activeRun.runId && run.finishedAt !== undefined ? run : null
  const hasEnded = isFollowing && (finishedRun !== null || realtimeError !== undefined)

  let runError: string | null = null
  if (hasEnded && !finishedRun) {
    runError = t("lostTrack")
  } else if (finishedRun && !finishedRun.isSuccess) {
    const status = readStatus(finishedRun.metadata)
    runError = status?.kind === "error" ? statusText(status) : t("failed")
  }
  const currentStatus = isFollowing && !hasEnded ? readStatus(run?.metadata) : null

  const start = useCallback(
    async (request: LldRunRequest): Promise<string | null> => {
      setStartError(null)
      setActiveRun(null)
      setIsStarting(true)
      try {
        const data = await requestApi("/api/ai/lld", {
          method: "POST",
          body: {
            roomId: projectId,
            mode: request.mode,
            ...(request.nodeIds ? { nodeIds: request.nodeIds } : {}),
            ...(request.instruction?.trim() ? { instruction: request.instruction.trim() } : {}),
            locale,
            ...(choice ? { modelId: choice.modelId, ...(choice.effort ? { effort: choice.effort } : {}) } : {}),
          },
        })
        const runId = readRunId(data)
        const nodeIds = readNodeIds(data)
        if (choice) applyRunDefaults(choice)

        let token: string | null = null
        try {
          token = readToken(await requestApi("/api/ai/lld/token", { method: "POST", body: { runId } }))
        } catch {
          setStartError(t("untracked"))
        }
        setActiveRun({ runId, token, nodeIds })
        return null
      } catch (failure) {
        const reason = requestFailure(failure)
        if (reason === 409) markDisconnected()
        const code = failure instanceof ApiError ? failure.message : null
        const message =
          reason === "network"
            ? tCommon("common.errors.network")
            : reason === 404
              ? tCommon("projects.errors.notFound")
              : reason === 409
                ? t("notConnected")
                : code === INVALID_MODEL
                  ? t("invalidModel")
                  : code === NOTHING_TO_DESIGN
                    ? t("nothingToDesign")
                    : code === TOO_MANY_COMPONENTS
                      ? t("tooMany")
                      : t("startFailed")
        setStartError(message)
        return message
      } finally {
        setIsStarting(false)
      }
    },
    [projectId, locale, choice, applyRunDefaults, markDisconnected, t, tCommon],
  )

  const output = finishedRun?.isSuccess ? finishedRun.output : undefined
  return {
    isRunning: isStarting || (isFollowing && !hasEnded),
    statusText: currentStatus ? statusText(currentStatus) : null,
    error: startError ?? runError,
    runningNodeIds: isFollowing && !hasEnded ? activeRun.nodeIds : [],
    endedRunId: hasEnded ? activeRun.runId : null,
    ready:
      finishedRun?.isSuccess && output
        ? { runId: finishedRun.id, designed: stringList(output.designed), failed: stringList(output.failed) }
        : null,
    start,
  }
}
