// Identity of the AI design agent in Liveblocks rooms and the IDs of the
// room's AI feeds (status and chat). Shared by the design task and the editor,
// so both sides agree on IDs. The feeds' payload schemas live in
// `types/tasks.ts`.

/**
 * The agent's Liveblocks user ID. It never collides with a Clerk user ID
 * (those start with `user_`), so the agent is always shown as someone else.
 */
export const AI_AGENT_USER_ID = "ghost-ai-agent"

/** User info shown for the agent in the avatar stack and on its cursor. */
export const AI_AGENT_INFO = {
  name: "Ghost AI",
  avatar: "",
  // The AI accent (`--accent-ai`); presence colors are data, not classes.
  color: "#6457f9",
} as const

/**
 * ID of the room feed every AI run writes its progress to. Message payloads
 * are `AiStatusMessage` (`types/tasks.ts`).
 */
export const AI_STATUS_FEED_ID = "ai-status-feed"

/**
 * ID of the room feed that holds the AI sidebar's chat messages. Separate from
 * the status feed: payloads are `AiChatMessage` (`types/tasks.ts`), and
 * clients create the feed when the first message is sent.
 */
export const AI_CHAT_FEED_ID = "ai-chat"
