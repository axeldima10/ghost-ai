import type { DialectText, TemplateSlot, TemplateStack } from "@/lib/starter-templates/stacks"
import type { CanvasSnapshot, EdgeArrowheads, EdgeFlow } from "@/types/canvas"

/** Gallery sections, in display order (`editor.templates.categories.<id>`). */
export const TEMPLATE_CATEGORIES = ["interview", "infrastructure", "starting-point"] as const

export type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number]

/** How much system design a template assumes (`editor.templates.levels.<id>`). */
export const TEMPLATE_LEVELS = ["beginner", "intermediate", "advanced"] as const

export type TemplateLevel = (typeof TEMPLATE_LEVELS)[number]

/** Topics a template teaches (`editor.templates.tags.<id>`). */
export const TEMPLATE_TAGS = [
  "caching",
  "databases",
  "queues",
  "real-time",
  "storage",
  "scaling",
  "payments",
  "consistency",
  "microservices",
  "security",
] as const

export type TemplateTag = (typeof TEMPLATE_TAGS)[number]

/**
 * Message keys of the templates (`editor.templates.items.<key>`): `name`,
 * `description`, `learn1`–`learn3` and the canvas text under `canvas`.
 */
export type TemplateMessageKey =
  | "urlShortener"
  | "realtimeChat"
  | "checkout"
  | "newsFeed"
  | "videoStreaming"
  | "rateLimiter"
  | "eventDriven"
  | "monolith"

/** The "What you'll learn" bullets every template has. */
export const TEMPLATE_LEARN_KEYS = ["learn1", "learn2", "learn3"] as const

/**
 * A real architecture the user can start from or add to a canvas (spec 42).
 * Its nodes and edges follow the canvas schema, but every sentence in them
 * (component labels and descriptions, zone titles, notes, connection notes)
 * is a message key under `editor.templates.items.<messageKey>.canvas`:
 * `localizeTemplate` turns it into canvas content in the user's language.
 * Technologies, protocols and connection labels (the request that travels,
 * spec 51) are never translated. The nodes and edges are in the recommended
 * stack; `applyStack` gives them in another one.
 */
export interface CanvasTemplate extends CanvasSnapshot {
  /** The recommended stack (why: `editor.templates.stack.reasons.<messageKey>`). */
  stack: TemplateStack
  /** Replaceable components: node ID → slot. */
  slots: Readonly<Record<string, TemplateSlot>>
  /** The connections as declared, for `applyStack`. */
  links: readonly Link[]
  id: string
  messageKey: TemplateMessageKey
  category: TemplateCategory
  level: TemplateLevel
  tags: readonly TemplateTag[]
}

/** A connection: the request that travels, what it means, how and over what. */
export interface Link {
  source: string
  target: string
  /**
   * The concrete request or message, in its protocol's own words, the same
   * in every language ("POST /api/links", "ClickRecorded"); one variant per
   * dialect when the store decides its wording. At most two, joined by " · ".
   */
  request: string | DialectText
  /** Message key of the sentence under it ("creates a short link"). */
  note: string
  flow: EdgeFlow
  /**
   * Protocol preset ID (`lib/edge-protocols.ts`) or a short name. Left out
   * when it follows the store or broker at either end.
   */
  protocol?: string
  /** Arrowheads, when the flow's default is not what the diagram means. */
  arrowheads?: EdgeArrowheads
}
