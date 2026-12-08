"use client"

import { useCallback } from "react"

import { useRoom } from "@liveblocks/react"

import { useHasAiChatFeed } from "@/hooks/use-ai-chat"
import { AI_CHAT_FEED_ID } from "@/lib/ai-agent"
import { requestApi } from "@/lib/api-client"
import { parseStoredBuildPackAnswers, type BuildPackAnswers } from "@/lib/build-pack-input"
import { prefillBuildPackAnswers } from "@/lib/build-pack-prefill"
import { latestBuildPackAnswersUrl } from "@/lib/build-pack-routes"
import type { CanvasSnapshot } from "@/types/canvas"
import { parseAiChatMessage } from "@/types/tasks"

/** Most chat feed pages read to find the first prompt (100 messages each). */
const MAX_CHAT_PAGES = 10
const CHAT_PAGE_SIZE = 100

/**
 * Reads the questionnaire's starting answers (spec 46): the last pack's
 * answers where it gave one, otherwise what the canvas and the chat answer
 * (project name and first chat prompt, "Assumed:" notes, canvas
 * technologies). A source that cannot be read is skipped. Must be used
 * inside a `RoomProvider`.
 */
export function useBuildPackPrefill(
  projectId: string,
  projectName: string,
  getCanvasSnapshot: () => CanvasSnapshot | null,
): () => Promise<BuildPackAnswers> {
  const room = useRoom()
  const hasChatFeed = useHasAiChatFeed()

  const readFirstPrompt = useCallback(async (): Promise<string | null> => {
    if (!hasChatFeed) return null
    const prompts: { createdAt: number; id: string; content: string }[] = []
    let cursor: string | undefined
    for (let page = 0; page < MAX_CHAT_PAGES; page++) {
      const result = await room.fetchFeedMessages(AI_CHAT_FEED_ID, { cursor, limit: CHAT_PAGE_SIZE })
      for (const feedMessage of result.messages) {
        const message = parseAiChatMessage(feedMessage.data)
        if (message?.role === "user") {
          prompts.push({ createdAt: feedMessage.createdAt, id: feedMessage.id, content: message.content })
        }
      }
      cursor = result.nextCursor
      if (!cursor) break
    }
    prompts.sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))
    return prompts[0]?.content ?? null
  }, [room, hasChatFeed])

  return useCallback(async () => {
    const [latest, firstPrompt] = await Promise.all([
      requestApi(latestBuildPackAnswersUrl(projectId), { method: "GET" }).then(
        (data) =>
          typeof data === "object" && data !== null && "answers" in data
            ? parseStoredBuildPackAnswers(data.answers)
            : null,
        () => null,
      ),
      readFirstPrompt().catch(() => null),
    ])
    const nodes = getCanvasSnapshot()?.nodes ?? []
    return prefillBuildPackAnswers({ projectName, firstPrompt, nodes }, latest)
  }, [projectId, projectName, getCanvasSnapshot, readFirstPrompt])
}
