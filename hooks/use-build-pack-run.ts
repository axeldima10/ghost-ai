"use client"

import { useCallback, useState } from "react"

import { useRoom } from "@liveblocks/react"
import { useRealtimeRun } from "@trigger.dev/react-hooks"
import { useLocale, useTranslations } from "next-intl"

import { useAiConnection } from "@/components/shell/ai-connection-provider"
import { useAiStatusText } from "@/hooks/use-ai-status-text"
import { readRunId, readStatus, readToken } from "@/hooks/use-spec-run"
import { INVALID_MODEL } from "@/lib/ai-providers"
import { ApiError, requestApi, requestFailure } from "@/lib/api-client"
import type { BuildPackAnswers } from "@/lib/build-pack-input"
import { isComponentNode } from "@/lib/canvas-nodes"
import type { generateBuildPack } from "@/trigger/generate-build-pack"
import type { CanvasSnapshot } from "@/types/canvas"

// Starts build pack generation from the Docs tab (spec 46) and follows the
// current user's run with Trigger.dev Realtime, like `useSpecRun`. The task
// reads the canvas, chat and latest spec itself; the client only checks the
// canvas is not empty. Must be used above the sidebar's tab panels, so the
// run keeps being followed across tab switches.

type ActiveRun = {
  runId: string
  /** Null when no token could be issued: the run goes on unfollowed. */
  token: string | null
}

export type BuildPackRun = {
  isRunning: boolean
  /** Current phase ("Writing 4 of 12…"), in the user's language. */
  statusText: string | null
  error: string | null
  /** The followed run once it has ended, so the list can reload. */
  endedRunId: string | null
  /** The pack the followed run saved, once it has succeeded. */
  readyPackId: string | null
  /** Starts a run; resolves null when it started, else why not (worded). */
  start: (answers: BuildPackAnswers) => Promise<string | null>
}

/** Why a pack could not be started before any request (`buildPacks.run.*`). */
type StartFailure = "canvasLoading" | "emptyCanvas"

class BuildPackStartError extends Error {
  constructor(readonly reason: StartFailure) {
    super(`Build pack not started: ${reason}`)
  }
}

export function useBuildPackRun(getCanvasSnapshot: () => CanvasSnapshot | null): BuildPackRun {
  const t = useTranslations()
  const locale = useLocale()
  const statusText = useAiStatusText()
  const room = useRoom()
  const { markDisconnected, choice, applyRunDefaults } = useAiConnection()
  const [activeRun, setActiveRun] = useState<ActiveRun | null>(null)
  const [isStarting, setIsStarting] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)

  const { run, error: realtimeError } = useRealtimeRun<typeof generateBuildPack>(activeRun?.runId, {
    accessToken: activeRun?.token ?? undefined,
    enabled: activeRun?.token != null,
    id: activeRun ? `build-pack-run-${activeRun.runId}` : undefined,
  })

  const isFollowing = activeRun !== null && activeRun.token !== null
  const finishedRun =
    isFollowing && run?.id === activeRun.runId && run.finishedAt !== undefined ? run : null
  const hasEnded = isFollowing && (finishedRun !== null || realtimeError !== undefined)

  let runError: string | null = null
  if (hasEnded && !finishedRun) {
    runError = t("buildPacks.run.lostTrack")
  } else if (finishedRun && !finishedRun.isSuccess) {
    const status = readStatus(finishedRun.metadata)
    runError = status?.kind === "error" ? statusText(status) : t("buildPacks.run.failed")
  }
  const currentStatus = isFollowing && !hasEnded ? readStatus(run?.metadata) : null

  const start = useCallback(
    async (answers: BuildPackAnswers): Promise<string | null> => {
      setStartError(null)
      setActiveRun(null)
      setIsStarting(true)
      try {
        const canvas = getCanvasSnapshot()
        if (!canvas) throw new BuildPackStartError("canvasLoading")
        if (!canvas.nodes.some(isComponentNode)) throw new BuildPackStartError("emptyCanvas")

        const runId = readRunId(
          await requestApi("/api/ai/build-pack", {
            method: "POST",
            body: {
              roomId: room.id,
              answers,
              locale,
              ...(choice
                ? { modelId: choice.modelId, ...(choice.effort ? { effort: choice.effort } : {}) }
                : {}),
            },
          }),
        )
        if (choice) applyRunDefaults(choice)

        let token: string | null = null
        try {
          token = readToken(
            await requestApi("/api/ai/build-pack/token", { method: "POST", body: { runId } }),
          )
        } catch {
          setStartError(t("buildPacks.run.untracked"))
        }
        setActiveRun({ runId, token })
        return null
      } catch (failure) {
        let message: string
        if (failure instanceof BuildPackStartError) {
          message = t(`buildPacks.run.${failure.reason}`)
        } else {
          const reason = requestFailure(failure)
          if (reason === 409) markDisconnected()
          message =
            reason === "network"
              ? t("common.errors.network")
              : reason === 404
                ? t("projects.errors.notFound")
                : reason === 409
                  ? t("buildPacks.run.notConnected")
                  : failure instanceof ApiError && failure.message === INVALID_MODEL
                    ? t("buildPacks.run.invalidModel")
                    : reason === 400
                      ? t("buildPacks.run.invalidAnswers")
                      : t("buildPacks.run.startFailed")
        }
        setStartError(message)
        return message
      } finally {
        setIsStarting(false)
      }
    },
    [getCanvasSnapshot, room.id, locale, t, markDisconnected, choice, applyRunDefaults],
  )

  return {
    isRunning: isStarting || (isFollowing && !hasEnded),
    statusText: currentStatus ? statusText(currentStatus) : null,
    error: startError ?? runError,
    endedRunId: hasEnded ? activeRun.runId : null,
    readyPackId:
      finishedRun?.isSuccess && typeof finishedRun.output?.packId === "string"
        ? finishedRun.output.packId
        : null,
    start,
  }
}
