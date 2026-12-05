import { z } from "zod"

// Payload of the room's AI status feed (`AI_STATUS_FEED_ID`): background AI
// tasks write one message per progress step, and every participant's editor
// shows the newest one. Generic on purpose, so design and spec generation can
// share the same feed.

/** Background AI tasks that report to the status feed. */
export const AI_TASK_KINDS = ["design", "spec"] as const

export type AiTaskKind = (typeof AI_TASK_KINDS)[number]

/** Run phases, in order; `error` replaces `complete` when a run fails. */
export const AI_STATUS_KINDS = [
  "started",
  "processing",
  "complete",
  "error",
] as const

export type AiStatusKind = (typeof AI_STATUS_KINDS)[number]

/**
 * One message in the status feed. A `type` alias: Liveblocks feed data must
 * be JSON-compatible.
 */
export type AiStatusMessage = {
  kind: AiStatusKind
  /** Short, user-facing description of what the AI is doing. */
  text?: string
  /** Which task wrote the message. */
  task?: AiTaskKind
  /** Trigger.dev run that wrote the message. */
  runId?: string
}

/** Longest status text shown; longer text is cut, not rejected. */
export const MAX_STATUS_TEXT_LENGTH = 280

function isOneOf<T extends string>(
  values: readonly T[],
  value: unknown,
): value is T {
  return typeof value === "string" && (values as readonly string[]).includes(value)
}

/**
 * Validates a feed message's data before it is displayed. Feed data arrives
 * from the network, so its declared type is not trusted: anything that is not
 * a status message returns null. Returns a clean copy (unknown fields dropped,
 * blank text removed, long text cut).
 */
export function parseAiStatusMessage(data: unknown): AiStatusMessage | null {
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    return null
  }
  const record = data as Record<string, unknown>
  if (!isOneOf(AI_STATUS_KINDS, record.kind)) return null

  const message: AiStatusMessage = { kind: record.kind }

  if (record.text !== undefined) {
    if (typeof record.text !== "string") return null
    const text = record.text.trim()
    if (text) {
      message.text =
        text.length > MAX_STATUS_TEXT_LENGTH
          ? `${text.slice(0, MAX_STATUS_TEXT_LENGTH - 1)}…`
          : text
    }
  }
  if (record.task !== undefined) {
    if (!isOneOf(AI_TASK_KINDS, record.task)) return null
    message.task = record.task
  }
  if (record.runId !== undefined) {
    if (typeof record.runId !== "string") return null
    message.runId = record.runId
  }
  return message
}

/** Whether a status says the run has ended (successfully or not). */
export function isFinishedStatus(message: AiStatusMessage): boolean {
  return message.kind === "complete" || message.kind === "error"
}

const DEFAULT_STATUS_TEXT: Record<AiStatusKind, string> = {
  started: "Ghost AI started working",
  processing: "Ghost AI is working…",
  complete: "Ghost AI finished",
  error: "Ghost AI ran into a problem",
}

/** The text to show for a status, with a default when it has none. */
export function statusText(message: AiStatusMessage): string {
  return message.text ?? DEFAULT_STATUS_TEXT[message.kind]
}

// ---------------------------------------------------------------------------
// Room chat (`AI_CHAT_FEED_ID`): messages people in the room write in the AI
// sidebar. A separate feed from the status feed above; the two never share
// messages.

/** Who wrote a chat message: a person in the room, or (later) Ghost AI. */
export const AI_CHAT_ROLES = ["user", "assistant"] as const

export type AiChatRole = (typeof AI_CHAT_ROLES)[number]

/** Longest chat message accepted, after trimming. */
export const MAX_CHAT_MESSAGE_LENGTH = 4000

/** Longest sender name shown; longer names are cut, not rejected. */
const MAX_SENDER_NAME_LENGTH = 80

/**
 * Schema of one chat feed message. Feed data comes from the network (any
 * participant can write to the feed), so every message is parsed with it
 * before it is shown, and before it is sent.
 */
export const aiChatMessageSchema = z.object({
  sender: z.object({
    /** Liveblocks user ID (the Clerk user ID for people). */
    id: z.string().trim().min(1).max(200),
    name: z
      .string()
      .trim()
      .min(1)
      .transform((name) =>
        name.length > MAX_SENDER_NAME_LENGTH
          ? `${name.slice(0, MAX_SENDER_NAME_LENGTH - 1)}…`
          : name,
      ),
    /** Profile image URL; empty when the sender has none. */
    avatar: z.string().max(2000).catch(""),
    /** Presence color of the sender (hex). */
    color: z
      .string()
      .regex(/^#[0-9a-f]{6}$/i)
      .optional()
      .catch(undefined),
  }),
  role: z.enum(AI_CHAT_ROLES),
  content: z.string().trim().min(1).max(MAX_CHAT_MESSAGE_LENGTH),
  /** When the message was written, in milliseconds since epoch. */
  timestamp: z.number().int().positive().finite(),
})

/**
 * One message in the chat feed. A `type` alias of plain JSON values, as
 * Liveblocks feed data requires.
 */
export type AiChatMessage = {
  sender: {
    id: string
    name: string
    avatar: string
    color?: string
  }
  role: AiChatRole
  content: string
  timestamp: number
}

/**
 * Validates a chat feed message. Returns a clean copy (unknown fields dropped,
 * text trimmed, long names cut), or null when the data is not a chat message.
 */
export function parseAiChatMessage(data: unknown): AiChatMessage | null {
  const result = aiChatMessageSchema.safeParse(data)
  if (!result.success) return null
  const { sender, ...rest } = result.data
  return {
    ...rest,
    sender: {
      id: sender.id,
      name: sender.name,
      avatar: sender.avatar,
      ...(sender.color ? { color: sender.color } : {}),
    },
  }
}
