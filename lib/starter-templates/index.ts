import { checkout } from "@/lib/starter-templates/checkout"
import { eventDriven } from "@/lib/starter-templates/event-driven"
import { monolith } from "@/lib/starter-templates/monolith"
import { newsFeed } from "@/lib/starter-templates/news-feed"
import { rateLimiter } from "@/lib/starter-templates/rate-limiter"
import { realtimeChat } from "@/lib/starter-templates/realtime-chat"
import type { CanvasTemplate } from "@/lib/starter-templates/types"
import { urlShortener } from "@/lib/starter-templates/url-shortener"
import { videoStreaming } from "@/lib/starter-templates/video-streaming"

export * from "@/lib/starter-templates/types"
export * from "@/lib/starter-templates/stacks"
export { applyStack } from "@/lib/starter-templates/apply-stack"
export { instantiateTemplate, placeBeside } from "@/lib/starter-templates/instantiate"
export { localizeTemplate, templateTechnologies, type TemplateText } from "@/lib/starter-templates/localize"

/** The starter templates (spec 42), in gallery order. */
export const CANVAS_TEMPLATES: readonly CanvasTemplate[] = [
  urlShortener,
  realtimeChat,
  checkout,
  newsFeed,
  videoStreaming,
  rateLimiter,
  eventDriven,
  monolith,
]

/** The template with this ID, if any. */
export function templateOf(id: string): CanvasTemplate | undefined {
  return CANVAS_TEMPLATES.find((template) => template.id === id)
}
