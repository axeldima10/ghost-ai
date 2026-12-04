// Liveblocks types for the whole app (hooks, node client, auth route).
// https://liveblocks.io/docs/api-reference/liveblocks-react#Typing-your-data
//
// Presence and user info must be JSON values, so they are `type` aliases:
// an `interface` has no index signature and Liveblocks rejects it.
// Storage, RoomEvent, ThreadMetadata and RoomInfo are added when a feature
// needs them; until then Liveblocks uses its defaults.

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
      /** True while this user is waiting on an AI generation. */
      isThinking: boolean
    }

    // Custom user info set when authenticating with a secret key
    UserMeta: {
      /** Clerk user ID. */
      id: string
      info: CollaboratorInfo
    }
  }
}
