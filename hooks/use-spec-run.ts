"use client"

import { useCallback, useState } from "react"

import { useRoom } from "@liveblocks/react"
import { useRealtimeRun } from "@trigger.dev/react-hooks"

import { useHasAiChatFeed } from "@/hooks/use-ai-chat"
import { AI_CHAT_FEED_ID } from "@/lib/ai-agent"
import { ApiError, requestApi } from "@/lib/api-client"
import { MAX_SPEC_CHAT_MESSAGES } from "@/lib/spec-input"
import type { generateSpec } from "@/trigger/generate-spec"
import type { CanvasSnapshot } from "@/types/canvas"
import { type AiChatMessage, parseAiChatMessage } from "@/types/tasks"

// Starts spec generation from the Specs tab and follows the current user's
// run with Trigger.dev Realtime. The task stores the spec itself; when the run
// ends `endedRunId` is set, so the spec list reloads. Must be used
// inside a `RoomProvider`, above the sidebar's tab panels (they unmount when
// the user switches tabs, and the run must keep being followed).

/** Most chat feed pages read for one spec (100 messages each). */
const MAX_CHAT_PAGES = 10
const CHAT_PAGE_SIZE = 100

type ActiveRun = {
  runId: string
  /** Null when no token could be issued: the run goes on unfollowed. */
  token: string | null
}

export type SpecRun = {
  /** True from the click until the run has finished. */
  isRunning: boolean
  /** Current phase of the run, as reported by the task. */
  statusText: string | null
  /** Why the last start or run failed. */
  error: string | null
  /** The followed run once it has ended, so the spec list can reload. */
  endedRunId: string | null
  start: () => Promise<void>
}

function readRunId(data: unknown): string {
  if (
    typeof data === "object" &&
    data !== null &&
    "runId" in data &&
    typeof data.runId === "string" &&
    data.runId !== ""
  ) {
    return data.runId
  }
  throw new ApiError("unexpected response", 502)
}

function readToken(data: unknown): string {
  if (
    typeof data === "object" &&
    data !== null &&
    "token" in data &&
    typeof data.token === "string" &&
    data.token !== ""
  ) {
    return data.token
  }
  throw new ApiError("unexpected response", 502)
}

function readStatusText(metadata: unknown): string | null {
  if (typeof metadata !== "object" || metadata === null) return null
  const { text } = metadata as Record<string, unknown>
  return typeof text === "string" && text.trim() ? text : null
}

/** The task's own failure message (metadata status `error`), else a generic one. */
function failureText(metadata: unknown): string {
  const isError =
    typeof metadata === "object" &&
    metadata !== null &&
    (metadata as Record<string, unknown>).status === "error"
  return (isError && readStatusText(metadata)) || "Spec generation failed. Try again."
}

function startErrorMessage(error: unknown): string {
  if (error instanceof SpecStartError) return error.message
  if (error instanceof ApiError) {
    return `Could not start the spec: ${error.message}.`
  }
  return "Could not start the spec: the server could not be reached."
}

class SpecStartError extends Error {}

export function useSpecRun(
  getCanvasSnapshot: () => CanvasSnapshot | null,
): SpecRun {
  const room = useRoom()
  const hasChatFeed = useHasAiChatFeed()
  /** The last run started from this client; kept after it ends. */
  const [activeRun, setActiveRun] = useState<ActiveRun | null>(null)
  const [isStarting, setIsStarting] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)

  const { run, error: realtimeError } = useRealtimeRun<typeof generateSpec>(
    activeRun?.runId,
    {
      accessToken: activeRun?.token ?? undefined,
      enabled: activeRun?.token != null,
      id: activeRun ? `spec-run-${activeRun.runId}` : undefined,
    },
  )

  // Everything about the run's end is derived from the realtime state.
  const isFollowing = activeRun !== null && activeRun.token !== null
  const finishedRun =
    isFollowing && run?.id === activeRun.runId && run.finishedAt !== undefined
      ? run
      : null
  const hasEnded = isFollowing && (finishedRun !== null || realtimeError !== undefined)

  let runError: string | null = null
  if (hasEnded && !finishedRun) {
    runError = "Lost track of the spec run. If it finishes, the spec appears in the list."
  } else if (finishedRun && !finishedRun.isSuccess) {
    runError = failureText(finishedRun.metadata)
  }

  /** The room's AI chat, oldest first, at most `MAX_SPEC_CHAT_MESSAGES`. */
  const readChatHistory = useCallback(async (): Promise<AiChatMessage[]> => {
    if (!hasChatFeed) return []
    const collected: { createdAt: number; id: string; message: AiChatMessage }[] = []
    let cursor: string | undefined
    for (let page = 0; page < MAX_CHAT_PAGES; page++) {
      const result = await room.fetchFeedMessages(AI_CHAT_FEED_ID, {
        cursor,
        limit: CHAT_PAGE_SIZE,
      })
      for (const feedMessage of result.messages) {
        const message = parseAiChatMessage(feedMessage.data)
        if (message) {
          collected.push({ createdAt: feedMessage.createdAt, id: feedMessage.id, message })
        }
      }
      cursor = result.nextCursor
      if (!cursor) break
    }
    // Server order, as the sidebar shows it; keep the newest messages.
    collected.sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))
    return collected.slice(-MAX_SPEC_CHAT_MESSAGES).map(({ message }) => message)
  }, [room, hasChatFeed])

  const start = useCallback(async () => {
    setStartError(null)
    setActiveRun(null)
    setIsStarting(true)
    try {
      const canvas = getCanvasSnapshot()
      if (!canvas) {
        throw new SpecStartError("The canvas is still loading. Try again in a moment.")
      }
      if (canvas.nodes.length === 0) {
        throw new SpecStartError("Add components to the canvas before generating a spec.")
      }
      const chatHistory = await readChatHistory().catch(() => {
        throw new SpecStartError("Could not read the AI chat. Try again.")
      })

      const runId = readRunId(
        await requestApi("/api/ai/spec", {
          method: "POST",
          body: {
            roomId: room.id,
            chatHistory,
            nodes: canvas.nodes,
            edges: canvas.edges,
          },
        }),
      )

      let token: string | null = null
      try {
        token = readToken(
          await requestApi("/api/ai/spec/token", { method: "POST", body: { runId } }),
        )
      } catch {
        // The run is going; it just cannot be followed from here.
        setStartError(
          "The spec is being generated, but its progress cannot be shown. Reopen the Specs tab in a minute to see it.",
        )
      }
      setActiveRun({ runId, token })
    } catch (failure) {
      setStartError(startErrorMessage(failure))
    } finally {
      setIsStarting(false)
    }
  }, [getCanvasSnapshot, readChatHistory, room.id])

  return {
    isRunning: isStarting || (isFollowing && !hasEnded),
    statusText: isFollowing && !hasEnded ? readStatusText(run?.metadata) : null,
    error: startError ?? runError,
    endedRunId: hasEnded ? activeRun.runId : null,
    start,
  }
}
