import { z } from "zod"

// Payload of the room's AI status feed (`AI_STATUS_FEED_ID`): background AI
// tasks write one message per progress step, and every participant's editor
// shows the newest one. Generic on purpose, so design and spec generation can
// share the same feed.

/** Background AI tasks that report to the status feed. */
export const AI_TASK_KINDS = ["design", "spec", "lld"] as const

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
 * What a status says, as a message key (`ai.status.codes.*` in
 * `messages/*.json`), so each client shows it in its own language. The values
 * each code takes are listed in `AiStatusValues`.
 */
export const AI_STATUS_CODES = [
  "designStarted",
  "designPlanning",
  "designReading",
  "designUpdating",
  "designDone",
  "designNotConfigured",
  "designFailed",
  "specStarted",
  "specWriting",
  "specSaving",
  "specReady",
  "specNotConfigured",
  "specFailed",
  "specSaveFailed",
  "rateLimited",
  // Spec 46: build pack runs (run metadata; `buildPackWriting` has `done` and `total`).
  "buildPackPlanning",
  "buildPackWriting",
  "buildPackSaving",
  "buildPackReady",
  "buildPackFailed",
  // Spec 53: low-level design runs (run metadata; `lldWriting` has `done`, `total`
  // and `name`, `lldReady` `designed` and `failed`). `lldSaved` (status feed,
  // `name`) tells every client in the room a design was saved.
  "lldContracts",
  "lldWriting",
  "lldFlows",
  "lldReady",
  "lldFailed",
  "lldSaved",
  // Spec 45: why a run on the starter's own AI connection failed.
  "aiNotConnected",
  "aiKeyRejected",
  "aiNoCredits",
  "aiModelNotFound",
  "aiNoToolCalls",
  "aiUnreachable",
  "aiProviderError",
] as const

export type AiStatusCode = (typeof AI_STATUS_CODES)[number]

/**
 * Values that fill a status code's message. Plain strings and numbers, so
 * they are JSON-compatible: `prompt` (designStarted), `nodes`/`edges`
 * (designReading), the design tally (designUpdating, designDone),
 * `summary` (designDone, the model's own words) and the review's unfixed
 * issues (designDone: `unlabeledEdges`, `vagueLabels`, `overlaps`, `zoneConflicts`, only
 * when not zero; since 41).
 */
export type AiStatusValues = Record<string, string | number>

/**
 * One message in the status feed. A `type` alias: Liveblocks feed data must
 * be JSON-compatible.
 */
export type AiStatusMessage = {
  kind: AiStatusKind
  /** What the AI is doing, as a message key; shown in each client's language. */
  code?: AiStatusCode
  /** Values for `code`'s message. */
  values?: AiStatusValues
  /**
   * English description, written alongside `code`; the fallback for
   * messages without a (known) code, such as those written before codes.
   */
  text?: string
  /** Which task wrote the message. */
  task?: AiTaskKind
  /** Trigger.dev run that wrote the message. */
  runId?: string
}

/** Longest status text shown; longer text is cut, not rejected. */
export const MAX_STATUS_TEXT_LENGTH = 280

/** Most values one status may carry. */
const MAX_STATUS_VALUES = 12

const STATUS_VALUE_KEY = /^[a-zA-Z]{1,32}$/

function cutStatusText(text: string): string {
  return text.length > MAX_STATUS_TEXT_LENGTH
    ? `${text.slice(0, MAX_STATUS_TEXT_LENGTH - 1)}…`
    : text
}

/**
 * Checks status values: a plain object of at most `MAX_STATUS_VALUES`
 * short keys, each a string (trimmed, cut) or a finite number. Null when
 * anything does not fit.
 */
function parseStatusValues(data: unknown): AiStatusValues | null {
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    return null
  }
  const entries = Object.entries(data)
  if (entries.length > MAX_STATUS_VALUES) return null
  const values: AiStatusValues = {}
  for (const [key, value] of entries) {
    if (!STATUS_VALUE_KEY.test(key)) return null
    if (typeof value === "string") values[key] = cutStatusText(value.trim())
    else if (typeof value === "number" && Number.isFinite(value)) values[key] = value
    else return null
  }
  return values
}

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
 * blank text removed, long text cut, an unknown code or invalid values
 * dropped).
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
      message.text = cutStatusText(text)
    }
  }
  // An unknown code or bad values only lose the code: the text still shows.
  if (isOneOf(AI_STATUS_CODES, record.code)) {
    const values =
      record.values === undefined ? {} : parseStatusValues(record.values)
    if (values) {
      message.code = record.code
      if (Object.keys(values).length > 0) message.values = values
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
