"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import { useRoom } from "@liveblocks/react"
import { useRealtimeRun } from "@trigger.dev/react-hooks"
import { useLocale, useTranslations } from "next-intl"

import { useAiConnection } from "@/components/shell/ai-connection-provider"
import { useSendAiChatMessage } from "@/hooks/use-ai-chat"
import {
  useAiStatusText,
  useDescribeDesignIssues,
  useDescribeTally,
} from "@/hooks/use-ai-status-text"
import { INVALID_MODEL, type AiRunChoice } from "@/lib/ai-providers"
import {
  ApiError,
  requestApi,
  requestFailure,
  UnexpectedResponseError,
} from "@/lib/api-client"
import type { designAgent } from "@/trigger/design-agent"
import { parseAiStatusMessage } from "@/types/tasks"

// Starts design runs from the AI sidebar and follows the current user's run
// with Trigger.dev Realtime. The canvas is not touched here: the agent edits
// Liveblocks Storage itself and `useLiveblocksFlow` shows the changes, and the
// room-wide status comes from the `ai-status-feed` feed (`useAiActivity`).
// The run is started in the user's language, so the AI writes labels and its
// summary in it; the final chat message is worded in it too.
// Must be used inside a `RoomProvider`, above anything that unmounts during a
// run (the sidebar's tab panels do).

/** The run this client started and is following. */
type ActiveRun = {
  runId: string
  publicToken: string
}

type DesignRunRealtime = ReturnType<typeof useRealtimeRun<typeof designAgent>>
type FinishedRun = NonNullable<DesignRunRealtime["run"]>

export type DesignRun = {
  /** True from submit until the run's final AI message is posted. */
  isRunActive: boolean
  /** False until the room has connected and the user is known. */
  canStart: boolean
  /**
   * Posts `prompt` to the room chat as the current user, then starts a run on
   * this room with `choice` (spec 45a; the model menu's current choice when
   * absent). Rejects with `AiChatSendError` only when the chat message could
   * not be posted (nothing is started then); failures to start the run are
   * posted to the chat as AI messages.
   */
  start: (prompt: string, choice?: AiRunChoice | null) => Promise<void>
}

function isStartResponse(
  data: unknown,
): data is { runId: string; publicToken: string } {
  return (
    typeof data === "object" &&
    data !== null &&
    "runId" in data &&
    typeof data.runId === "string" &&
    data.runId !== "" &&
    "publicToken" in data &&
    typeof data.publicToken === "string" &&
    data.publicToken !== ""
  )
}

export function useDesignRun(): DesignRun {
  const t = useTranslations()
  const locale = useLocale()
  const describeTally = useDescribeTally()
  const describeIssues = useDescribeDesignIssues()
  const statusText = useAiStatusText()
  const { markDisconnected, choice: currentChoice, applyRunDefaults } = useAiConnection()
  const roomId = useRoom().id
  const { canSend, send, sendAssistant } = useSendAiChatMessage()
  const [activeRun, setActiveRun] = useState<ActiveRun | null>(null)
  const [isStarting, setIsStarting] = useState(false)
  /** The run whose final message was already posted (posted once only). */
  const finishedRunId = useRef<string | null>(null)

  const { run, error } = useRealtimeRun<typeof designAgent>(activeRun?.runId, {
    accessToken: activeRun?.publicToken,
    enabled: activeRun !== null,
    // State per run, so a previous run's result never stands for the next.
    id: activeRun ? `design-run-${activeRun.runId}` : undefined,
  })

  /** The AI's final chat message for a finished run. */
  const finalMessage = useCallback(
    (run: FinishedRun): string => {
      if (run.isSuccess && run.output) {
        // Runs from before spec 41 have no issues.
        const issues = describeIssues(run.output.issues ? { ...run.output.issues } : undefined)
        const summary = run.output.summary.trim()
        const changes = describeTally({ ...run.output })
        const result =
          summary ||
          (changes ? t("ai.run.updated", { changes }) : t("ai.run.noChanges"))
        return issues ? `${result} ${issues}` : result
      }
      if (run.status === "CANCELED") return t("ai.run.canceled")
      if (run.status === "TIMED_OUT" || run.status === "EXPIRED") {
        return t("ai.run.timedOut")
      }
      // Why the run failed (spec 45: key refused, no credits, model gone…),
      // from the code the task put in its metadata.
      const failureCode =
        typeof run.metadata === "object" && run.metadata !== null
          ? (run.metadata as Record<string, unknown>).failureCode
          : undefined
      const failure = parseAiStatusMessage({ kind: "error", code: failureCode })
      if (failure?.code) return statusText(failure)
      return t("ai.run.failed")
    },
    [t, describeTally, describeIssues, statusText],
  )

  // Run finished (or could not be followed): post the AI's final message to
  // the room chat and reset, which re-enables the input.
  useEffect(() => {
    if (!activeRun || finishedRunId.current === activeRun.runId) return
    const finished = run?.id === activeRun.runId && run.finishedAt !== undefined
    if (!finished && !error) return

    finishedRunId.current = activeRun.runId
    const content = finished ? finalMessage(run) : t("ai.run.lostTrack")
    void sendAssistant(content)
      .catch(() => {
        // The chat could not be reached; the status feed still shows the result.
      })
      .finally(() => {
        setActiveRun((current) =>
          current?.runId === activeRun.runId ? null : current,
        )
      })
  }, [activeRun, run, error, sendAssistant, finalMessage, t])

  const start = useCallback(
    async (prompt: string, requested?: AiRunChoice | null) => {
      const choice = requested ?? currentChoice
      setIsStarting(true)
      try {
        // Rejects with `AiChatSendError`; then nothing is started.
        await send(prompt)
        try {
          const data = await requestApi("/api/ai/design", {
            method: "POST",
            body: {
              prompt,
              roomId,
              locale,
              // Spec 45a; the server falls back to the connection's defaults.
              ...(choice
                ? { modelId: choice.modelId, ...(choice.effort ? { effort: choice.effort } : {}) }
                : {}),
            },
          })
          if (!isStartResponse(data)) throw new UnexpectedResponseError()
          setActiveRun({ runId: data.runId, publicToken: data.publicToken })
          // The route made this choice the connection's defaults.
          if (choice) applyRunDefaults(choice)
        } catch (startError) {
          const failure = requestFailure(startError)
          // 409: the user has no AI connection (spec 45); the sidebar then
          // shows "Connect your AI".
          if (failure === 409) markDisconnected()
          const message =
            failure === "network"
              ? t("common.errors.network")
              : failure === 404
                ? t("projects.errors.notFound")
                : failure === 409
                  ? t("ai.run.notConnected")
                  : startError instanceof ApiError && startError.message === INVALID_MODEL
                    ? t("ai.run.invalidModel")
                    : t("ai.run.startFailed")
          await sendAssistant(message).catch(() => {})
        }
      } finally {
        setIsStarting(false)
      }
    },
    [roomId, locale, send, sendAssistant, t, markDisconnected, currentChoice, applyRunDefaults],
  )

  return {
    isRunActive: isStarting || activeRun !== null,
    canStart: canSend,
    start,
  }
}
