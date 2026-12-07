import type { CanvasSnapshot } from "@/types/canvas"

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
 * Its nodes and edges follow the canvas schema, but every text in them
 * (component labels and descriptions, zone titles, notes, connection actions
 * and notes) is a message key under `editor.templates.items.<messageKey>.canvas`:
 * `localizeTemplate` turns it into canvas content in the user's language.
 * Technologies and protocols are catalog IDs and are never translated.
 */
export interface CanvasTemplate extends CanvasSnapshot {
  id: string
  messageKey: TemplateMessageKey
  category: TemplateCategory
  level: TemplateLevel
  tags: readonly TemplateTag[]
}
