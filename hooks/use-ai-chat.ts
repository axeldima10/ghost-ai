"use client"

import { useCallback, useMemo } from "react"

import {
  useCreateFeed,
  useCreateFeedMessage,
  useFeedMessages,
  useFeeds,
  useSelf,
} from "@liveblocks/react"

import {
  AI_AGENT_INFO,
  AI_AGENT_USER_ID,
  AI_CHAT_FEED_ID,
} from "@/lib/ai-agent"
import {
  MAX_CHAT_MESSAGE_LENGTH,
  parseAiChatMessage,
  type AiChatMessage,
} from "@/types/tasks"

// Room chat of the AI sidebar, stored in the Liveblocks feed `ai-chat` of the
// current room (never in the AI status feed). Must be used inside a
// `RoomProvider`; the hooks are the non-suspense variants, so the sidebar
// renders while the room connects.

/** Page size when loading the chat; older pages load on request. */
const CHAT_PAGE_SIZE = 50

/** A validated chat message with its feed message ID. */
export type AiChatEntry = {
  id: string
  message: AiChatMessage
}

/** Whether the room has the chat feed yet (it is created by the first message). */
export function useHasAiChatFeed(): boolean {
  const { feeds } = useFeeds()
  return feeds?.some((feed) => feed.feedId === AI_CHAT_FEED_ID) === true
}

export type AiChatFeed = {
  /** Valid messages, oldest first. Invalid feed data is skipped. */
  entries: AiChatEntry[]
  isLoading: boolean
  error: Error | undefined
  /** False while older messages are still on the server. */
  hasFetchedAll: boolean
  isFetchingMore: boolean
  fetchMore: () => void
}

/**
 * Subscribes to the chat feed and validates each message with
 * `parseAiChatMessage` before it is shown. Only call it once the feed exists
 * (`useHasAiChatFeed`), as the status feed does.
 */
export function useAiChatFeed(): AiChatFeed {
  const result = useFeedMessages(AI_CHAT_FEED_ID, { limit: CHAT_PAGE_SIZE })
  const { messages } = result

  const entries = useMemo(() => {
    const valid: (AiChatEntry & { createdAt: number })[] = []
    for (const feedMessage of messages ?? []) {
      const message = parseAiChatMessage(feedMessage.data)
      if (!message) continue
      valid.push({
        id: feedMessage.id,
        createdAt: feedMessage.createdAt,
        message,
      })
    }
    // Order by when the server received each message (not the sender's
    // clock), so everyone sees the same order.
    valid.sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))
    return valid.map(({ id, message }) => ({ id, message }))
  }, [messages])

  return {
    entries,
    isLoading: result.isLoading,
    error: result.error,
    hasFetchedAll: result.hasFetchedAll ?? true,
    isFetchingMore: result.isFetchingMore ?? false,
    fetchMore: result.fetchMore ?? noop,
  }
}

function noop() {}

/** Why a chat message was not sent; the UI words it (`ai.chat.errors`). */
export type AiChatSendFailure = "invalid" | "notSent" | "notConnected" | "tooLong"

/** A chat message that was not sent, with why. */
export class AiChatSendError extends Error {
  constructor(readonly reason: AiChatSendFailure) {
    super(`Chat message not sent: ${reason}`)
  }
}

export type SendAiChatMessage = {
  /** The current user's Liveblocks (Clerk) user ID; null until connected. */
  currentUserId: string | null
  /** False until the room has connected and the user is known. */
  canSend: boolean
  /** Sends a message as the current user. Rejects with `AiChatSendError`. */
  send: (content: string) => Promise<void>
  /**
   * Posts a Ghost AI message (`role: "assistant"`, sender = the design agent),
   * such as a run's final reply or an error. Rejects with `AiChatSendError`.
   */
  sendAssistant: (content: string) => Promise<void>
}

/** Cuts text to the chat's maximum length, marking the cut. */
function fitChatContent(content: string): string {
  const trimmed = content.trim()
  return trimmed.length <= MAX_CHAT_MESSAGE_LENGTH
    ? trimmed
    : `${trimmed.slice(0, MAX_CHAT_MESSAGE_LENGTH - 1).trimEnd()}…`
}

/**
 * Sends chat messages to the room's chat feed: as the current user (name,
 * avatar and color from the Liveblocks session) or as Ghost AI. Creates the
 * feed first when the room has none.
 */
export function useSendAiChatMessage(): SendAiChatMessage {
  const userId = useSelf((me) => me.id) ?? null
  const info = useSelf((me) => me.info) ?? null
  const hasFeed = useHasAiChatFeed()
  const createFeed = useCreateFeed()
  const createFeedMessage = useCreateFeedMessage()

  /** Validates `draft` with the same schema that guards rendering, then posts it. */
  const post = useCallback(
    async (draft: unknown) => {
      const message = parseAiChatMessage(draft)
      if (!message) {
        throw new AiChatSendError("invalid")
      }

      if (!hasFeed) {
        try {
          await createFeed(AI_CHAT_FEED_ID)
        } catch {
          // Most likely someone else created it at the same moment; if the
          // feed really is missing, adding the message below fails instead.
        }
      }
      try {
        await createFeedMessage(AI_CHAT_FEED_ID, message)
      } catch {
        throw new AiChatSendError("notSent")
      }
    },
    [hasFeed, createFeed, createFeedMessage],
  )

  const send = useCallback(
    async (content: string) => {
      if (!userId || !info) {
        throw new AiChatSendError("notConnected")
      }
      if (content.trim().length > MAX_CHAT_MESSAGE_LENGTH) {
        throw new AiChatSendError("tooLong")
      }
      await post({
        sender: {
          id: userId,
          name: info.name,
          avatar: info.avatar,
          color: info.color,
        },
        role: "user",
        content,
        timestamp: Date.now(),
      })
    },
    [userId, info, post],
  )

  const sendAssistant = useCallback(
    (content: string) =>
      post({
        sender: {
          id: AI_AGENT_USER_ID,
          name: AI_AGENT_INFO.name,
          avatar: AI_AGENT_INFO.avatar,
          color: AI_AGENT_INFO.color,
        },
        role: "assistant",
        content: fitChatContent(content),
        timestamp: Date.now(),
      }),
    [post],
  )

  return {
    currentUserId: userId,
    canSend: userId !== null && info !== null,
    send,
    sendAssistant,
  }
}
