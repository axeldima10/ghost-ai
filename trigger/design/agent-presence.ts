import { logger } from "@trigger.dev/sdk"

import { AI_AGENT_INFO, AI_AGENT_USER_ID } from "@/lib/ai-agent"
import type { CursorPosition } from "@/liveblocks.config"

import { getTaskLiveblocks } from "./liveblocks-client"

/** How long one presence update lasts unless it is renewed (seconds). */
const PRESENCE_TTL_SECONDS = 60
/** Renew the presence well before it expires, even while the model thinks. */
const HEARTBEAT_MS = 20_000
/** The shortest TTL Liveblocks accepts; used to clear the presence. */
const CLEAR_TTL_SECONDS = 2

/**
 * The design agent's presence in a room: a cursor and the `thinking` flag,
 * the same Presence shape people have, so the existing avatar stack and live
 * cursors show it. Presence is set over the REST API with a TTL, renewed on
 * every change and by a heartbeat, and cleared by `stop()`.
 *
 * Presence is cosmetic: failures are logged and never fail the run.
 */
export class AgentPresence {
  private cursor: CursorPosition | null = null
  private heartbeat: ReturnType<typeof setInterval> | undefined

  constructor(private readonly roomId: string) {}

  /** Shows the agent as thinking, with its cursor at `cursor`. */
  async start(cursor: CursorPosition | null): Promise<void> {
    this.cursor = cursor
    await this.publish(true, PRESENCE_TTL_SECONDS)
    this.heartbeat = setInterval(() => {
      void this.publish(true, PRESENCE_TTL_SECONDS)
    }, HEARTBEAT_MS)
  }

  /** Moves the agent's cursor (flow coordinates). */
  async moveTo(cursor: CursorPosition): Promise<void> {
    this.cursor = cursor
    await this.publish(true, PRESENCE_TTL_SECONDS)
  }

  /**
   * Stops thinking and removes the cursor. There is no delete endpoint, so
   * the cleared presence is sent with the shortest TTL and expires in ~2s.
   */
  async stop(): Promise<void> {
    clearInterval(this.heartbeat)
    this.heartbeat = undefined
    this.cursor = null
    await this.publish(false, CLEAR_TTL_SECONDS)
  }

  private async publish(thinking: boolean, ttl: number): Promise<void> {
    try {
      await getTaskLiveblocks().setPresence(this.roomId, {
        userId: AI_AGENT_USER_ID,
        data: { cursor: this.cursor, thinking },
        userInfo: { ...AI_AGENT_INFO },
        ttl,
      })
    } catch (error) {
      logger.warn("Could not update the agent's presence", {
        roomId: this.roomId,
        error: error instanceof Error ? error.message : String(error),
      })
    }
  }
}
