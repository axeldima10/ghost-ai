"use client"

import { useCallback, useState } from "react"

import { useRoom } from "@liveblocks/react"
import { useRealtimeRun } from "@trigger.dev/react-hooks"
import { useLocale, useTranslations } from "next-intl"

import { useAiConnection } from "@/components/shell/ai-connection-provider"
import { useHasAiChatFeed } from "@/hooks/use-ai-chat"
import { useAiStatusText } from "@/hooks/use-ai-status-text"
import { AI_CHAT_FEED_ID } from "@/lib/ai-agent"
import { INVALID_MODEL } from "@/lib/ai-providers"
import {
  ApiError,
  requestApi,
  requestFailure,
  UnexpectedResponseError,
} from "@/lib/api-client"
import { MAX_SPEC_CHAT_MESSAGES } from "@/lib/spec-input"
import type { generateSpec } from "@/trigger/generate-spec"
import type { CanvasSnapshot } from "@/types/canvas"
import {
  type AiChatMessage,
  type AiStatusMessage,
  parseAiChatMessage,
  parseAiStatusMessage,
} from "@/types/tasks"

// Starts spec generation from the Docs tab and follows the current user's
// run with Trigger.dev Realtime. The spec is written in the user's language,
// and the run's progress (metadata codes) is shown in it. The task stores the
// spec itself; when the run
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
  /** Current phase of the run, as reported by the task, in the user's language. */
  statusText: string | null
  /** Why the last start or run failed. */
  error: string | null
  /** The followed run once it has ended, so the spec list can reload. */
  endedRunId: string | null
  /** The spec the followed run saved, once it has succeeded (spec 43: "Spec ready"). */
  readySpecId: string | null
  start: () => Promise<void>
}

export function readRunId(data: unknown): string {
  if (
    typeof data === "object" &&
    data !== null &&
    "runId" in data &&
    typeof data.runId === "string" &&
    data.runId !== ""
  ) {
    return data.runId
  }
  throw new UnexpectedResponseError()
}

export function readToken(data: unknown): string {
  if (
    typeof data === "object" &&
    data !== null &&
    "token" in data &&
    typeof data.token === "string" &&
    data.token !== ""
  ) {
    return data.token
  }
  throw new UnexpectedResponseError()
}

/**
 * The run's metadata (`SpecRunMetadata`: `status`, `code`, `text`) as a
 * status message, validated like the room's status feed; null when it has
 * none yet.
 */
export function readStatus(metadata: unknown): AiStatusMessage | null {
  if (typeof metadata !== "object" || metadata === null) return null
  const { status, code, text, values } = metadata as Record<string, unknown>
  // `values` only in build pack runs (spec 46: `{ done, total }` while writing).
  return parseAiStatusMessage({ kind: status, code, text, ...(values ? { values } : {}) })
}

/** Why a spec could not be started before any request (`specs.run.*`). */
type SpecStartFailure = "canvasLoading" | "emptyCanvas" | "chatUnreadable"

class SpecStartError extends Error {
  constructor(readonly reason: SpecStartFailure) {
    super(`Spec not started: ${reason}`)
  }
}

export function useSpecRun(
  getCanvasSnapshot: () => CanvasSnapshot | null,
): SpecRun {
  const t = useTranslations()
  const locale = useLocale()
  const statusText = useAiStatusText()
  const room = useRoom()
  const hasChatFeed = useHasAiChatFeed()
  const { markDisconnected, choice, applyRunDefaults } = useAiConnection()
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
    runError = t("specs.run.lostTrack")
  } else if (finishedRun && !finishedRun.isSuccess) {
    // The task's own failure status when it wrote one, else a generic line.
    const status = readStatus(finishedRun.metadata)
    runError =
      status?.kind === "error" ? statusText(status) : t("specs.run.failed")
  }
  const currentStatus =
    isFollowing && !hasEnded ? readStatus(run?.metadata) : null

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
        throw new SpecStartError("canvasLoading")
      }
      if (canvas.nodes.length === 0) {
        throw new SpecStartError("emptyCanvas")
      }
      const chatHistory = await readChatHistory().catch(() => {
        throw new SpecStartError("chatUnreadable")
      })

      const runId = readRunId(
        await requestApi("/api/ai/spec", {
          method: "POST",
          body: {
            roomId: room.id,
            chatHistory,
            nodes: canvas.nodes,
            edges: canvas.edges,
            locale,
            // The model menu's choice (spec 45a); the server falls back to the defaults.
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
          await requestApi("/api/ai/spec/token", { method: "POST", body: { runId } }),
        )
      } catch {
        // The run is going; it just cannot be followed from here.
        setStartError(t("specs.run.untracked"))
      }
      setActiveRun({ runId, token })
    } catch (failure) {
      if (failure instanceof SpecStartError) {
        setStartError(t(`specs.run.${failure.reason}`))
      } else {
        const reason = requestFailure(failure)
        // 409: the user has no AI connection (spec 45).
        if (reason === 409) markDisconnected()
        setStartError(
          reason === "network"
            ? t("common.errors.network")
            : reason === 404
              ? t("projects.errors.notFound")
              : reason === 409
                ? t("specs.run.notConnected")
                : failure instanceof ApiError && failure.message === INVALID_MODEL
                  ? t("specs.run.invalidModel")
                  : t("specs.run.startFailed"),
        )
      }
    } finally {
      setIsStarting(false)
    }
  }, [
    getCanvasSnapshot,
    readChatHistory,
    room.id,
    locale,
    t,
    markDisconnected,
    choice,
    applyRunDefaults,
  ])

  return {
    isRunning: isStarting || (isFollowing && !hasEnded),
    statusText: currentStatus ? statusText(currentStatus) : null,
    error: startError ?? runError,
    endedRunId: hasEnded ? activeRun.runId : null,
    readySpecId:
      finishedRun?.isSuccess && typeof finishedRun.output?.specId === "string"
        ? finishedRun.output.specId
        : null,
    start,
  }
}
