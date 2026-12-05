"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import { useRoom } from "@liveblocks/react"
import { useRealtimeRun } from "@trigger.dev/react-hooks"

import { useSendAiChatMessage } from "@/hooks/use-ai-chat"
import { ApiError, requestApi } from "@/lib/api-client"
import type { designAgent } from "@/trigger/design-agent"

// Starts design runs from the AI sidebar and follows the current user's run
// with Trigger.dev Realtime. The canvas is not touched here: the agent edits
// Liveblocks Storage itself and `useLiveblocksFlow` shows the changes, and the
// room-wide status comes from the `ai-status-feed` feed (`useAiActivity`).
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
   * this room. Rejects with `AiChatSendError` only when the chat message could
   * not be posted (nothing is started then); failures to start the run are
   * posted to the chat as AI messages.
   */
  start: (prompt: string) => Promise<void>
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

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`
}

/** The AI's final chat message for a finished run. */
function finalMessage(run: FinishedRun): string {
  if (run.isSuccess && run.output) {
    const summary = run.output.summary.trim()
    if (summary) return summary
    const { nodesAdded, nodesUpdated, nodesDeleted, edgesAdded, edgesDeleted } =
      run.output
    const changes = [
      nodesAdded && `${plural(nodesAdded, "node")} added`,
      nodesUpdated && `${plural(nodesUpdated, "node")} updated`,
      nodesDeleted && `${plural(nodesDeleted, "node")} removed`,
      edgesAdded && `${plural(edgesAdded, "edge")} added`,
      edgesDeleted && `${plural(edgesDeleted, "edge")} removed`,
    ].filter(Boolean)
    return changes.length > 0
      ? `Design updated: ${changes.join(", ")}.`
      : "Done. The canvas needed no changes."
  }
  if (run.status === "CANCELED") return "The design run was canceled."
  if (run.status === "TIMED_OUT" || run.status === "EXPIRED") {
    return "The design run took too long and was stopped. Changes made so far stay on the canvas."
  }
  return "The design run failed. Changes made before the error stay on the canvas. Try again."
}

function startErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return `Could not start the design: ${error.message}.`
  }
  return "Could not start the design: the server could not be reached."
}

export function useDesignRun(): DesignRun {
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

  // Run finished (or could not be followed): post the AI's final message to
  // the room chat and reset, which re-enables the input.
  useEffect(() => {
    if (!activeRun || finishedRunId.current === activeRun.runId) return
    const finished = run?.id === activeRun.runId && run.finishedAt !== undefined
    if (!finished && !error) return

    finishedRunId.current = activeRun.runId
    const content = finished
      ? finalMessage(run)
      : "Lost track of the design run. Its changes still appear on the canvas as they are made."
    void sendAssistant(content)
      .catch(() => {
        // The chat could not be reached; the status feed still shows the result.
      })
      .finally(() => {
        setActiveRun((current) =>
          current?.runId === activeRun.runId ? null : current,
        )
      })
  }, [activeRun, run, error, sendAssistant])

  const start = useCallback(
    async (prompt: string) => {
      setIsStarting(true)
      try {
        // Rejects with `AiChatSendError`; then nothing is started.
        await send(prompt)
        try {
          const data = await requestApi("/api/ai/design", {
            method: "POST",
            body: { prompt, roomId },
          })
          if (!isStartResponse(data)) {
            throw new ApiError("unexpected response", 502)
          }
          setActiveRun({ runId: data.runId, publicToken: data.publicToken })
        } catch (startError) {
          await sendAssistant(startErrorMessage(startError)).catch(() => {})
        }
      } finally {
        setIsStarting(false)
      }
    },
    [roomId, send, sendAssistant],
  )

  return {
    isRunActive: isStarting || activeRun !== null,
    canStart: canSend,
    start,
  }
}
