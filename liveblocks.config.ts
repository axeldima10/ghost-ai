// Liveblocks types for the whole app (hooks, node client, auth route).
// https://liveblocks.io/docs/api-reference/liveblocks-react#Typing-your-data
//
// Presence and user info must be JSON values, so they are `type` aliases:
// an `interface` has no index signature and Liveblocks rejects it.
// Storage, RoomEvent, ThreadMetadata and RoomInfo are added when a feature
// needs them; until then Liveblocks uses its defaults.

import type { AiChatMessage, AiStatusMessage } from "@/types/tasks"

/** A pointer position in canvas (flow) coordinates. */
export type CursorPosition = {
  x: number
  y: number
}

/** Info attached to a user's session by `POST /api/liveblocks-auth`. */
export type CollaboratorInfo = {
  /** Clerk display name, falling back to username, email, then "Anonymous". */
  name: string
  /** Clerk profile image URL. */
  avatar: string
  /** Cursor color, derived from the user ID (`getCursorColor`). */
  color: string
}

declare global {
  interface Liveblocks {
    // Each user's Presence, for useMyPresence, useOthers, etc.
    Presence: {
      /** Null while the pointer is outside the canvas. */
      cursor: CursorPosition | null
      /**
       * True while this participant is working on an AI generation. The
       * design agent sets it on its own presence while a run is in progress.
       */
      thinking: boolean
    }

    // Messages of the room's feeds: the AI status feed (`AI_STATUS_FEED_ID`),
    // written by background AI tasks, and the sidebar chat feed
    // (`AI_CHAT_FEED_ID`), written by people in the room. Liveblocks has one
    // data type for every feed, hence the union; clients still validate each
    // message (`parseAiStatusMessage` / `parseAiChatMessage`) before
    // displaying it.
    FeedMessageData: AiStatusMessage | AiChatMessage

    // Custom user info set when authenticating with a secret key
    UserMeta: {
      /** Clerk user ID. */
      id: string
      info: CollaboratorInfo
    }
  }
}
