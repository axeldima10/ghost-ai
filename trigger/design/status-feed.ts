import { LiveblocksError } from "@liveblocks/node"
import { logger } from "@trigger.dev/sdk"

import { AI_STATUS_FEED_ID } from "@/lib/ai-agent"
import {
  MAX_STATUS_TEXT_LENGTH,
  type AiStatusCode,
  type AiStatusKind,
  type AiStatusMessage,
  type AiStatusValues,
  type AiTaskKind,
} from "@/types/tasks"

import { getTaskLiveblocks } from "./liveblocks-client"

/**
 * Messages kept in the feed. Older ones are deleted when a run starts, so the
 * feed stays small enough for clients to load in one page.
 */
export const MAX_STATUS_MESSAGES = 30

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** What a status says: a message key with its values, plus English text. */
export type StatusUpdate = {
  code: AiStatusCode
  values?: AiStatusValues
  /** English fallback, for clients that do not know `code` (and the logs). */
  text: string
}

/**
 * Writes a run's progress to the room's AI status feed, which every
 * participant's canvas shows. Each message carries a code and values, so
 * every participant reads it in their own language. Like presence, status is
 * best effort: a failed write is logged and the run carries on.
 */
export class StatusFeed {
  constructor(
    private readonly roomId: string,
    private readonly runId: string,
    /** Which task writes (since 53, low-level design runs write `lld`). */
    private readonly task: AiTaskKind = "design",
  ) {}

  /** Creates the feed if the room does not have it yet, and trims old messages. */
  async prepare(): Promise<void> {
    const liveblocks = getTaskLiveblocks()
    try {
      await liveblocks.createFeed({
        roomId: this.roomId,
        feedId: AI_STATUS_FEED_ID,
      })
    } catch (error) {
      // 409: the feed already exists, which is the usual case.
      if (!(error instanceof LiveblocksError && error.status === 409)) {
        logger.warn("Could not create the AI status feed", {
          roomId: this.roomId,
          error: errorMessage(error),
        })
        return
      }
    }

    try {
      const { data } = await liveblocks.getFeedMessages({
        roomId: this.roomId,
        feedId: AI_STATUS_FEED_ID,
      })
      const stale = [...data]
        .sort((a, b) => b.createdAt - a.createdAt)
        // Leave room for the messages this run is about to add.
        .slice(MAX_STATUS_MESSAGES - 5)
      await Promise.all(
        stale.map((message) =>
          liveblocks.deleteFeedMessage({
            roomId: this.roomId,
            feedId: AI_STATUS_FEED_ID,
            messageId: message.id,
          }),
        ),
      )
    } catch (error) {
      logger.warn("Could not trim the AI status feed", {
        roomId: this.roomId,
        error: errorMessage(error),
      })
    }
  }

  /** Adds a status message for this run. */
  async publish(
    kind: AiStatusKind,
    { code, values, text }: StatusUpdate,
  ): Promise<void> {
    const data: AiStatusMessage = {
      kind,
      task: this.task,
      runId: this.runId,
      code,
      ...(values ? { values } : {}),
      text: text.length > MAX_STATUS_TEXT_LENGTH
        ? `${text.slice(0, MAX_STATUS_TEXT_LENGTH - 1)}…`
        : text,
    }
    logger.info("AI status", { ...data })
    try {
      await getTaskLiveblocks().createFeedMessage({
        roomId: this.roomId,
        feedId: AI_STATUS_FEED_ID,
        data,
      })
    } catch (error) {
      logger.warn("Could not publish a design status", {
        roomId: this.roomId,
        error: errorMessage(error),
      })
    }
  }
}
