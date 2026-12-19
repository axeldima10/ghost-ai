import type { EdgeFlow } from "@/types/canvas"

/**
 * Connection labels say what travels (spec 51): the concrete request or
 * message in its protocol's own words, not a loose verb. Two requests on one
 * connection are joined with " · ".
 */

/** The separator between two requests on one connection. */
export const REQUEST_SEPARATOR = " · "

const REQUEST_FORMS: readonly RegExp[] = [
  // GET /api/links, INSERT orders, LPUSH timeline:{user}, EVAL take_token
  /^[A-Z]{3,}\s+\S+/,
  // PutItem links, ReserveRange, OrderPlaced
  /^[A-Z][a-z0-9]+(?:[A-Z][a-z0-9]*)+(?:\s|\(|\{|$)/,
  // message.send, order.created
  /^[a-z][\w-]*(?:\.[\w-]+)+$/,
]

/** Whether a label names concrete requests or messages. */
export function isRequestLabel(label: string): boolean {
  const parts = label.split(REQUEST_SEPARATOR).map((part) => part.trim())
  return parts.every((part) => REQUEST_FORMS.some((form) => form.test(part)))
}

/**
 * Whether a connection's label is too vague ("reads", "calls the API").
 * Replication and dependency lines carry no single request, and a missing
 * label is its own problem.
 */
export function isVagueLabel(label: string, flow: EdgeFlow | undefined): boolean {
  if (flow === "replication" || flow === "dependency") return false
  return label.trim() !== "" && !isRequestLabel(label)
}
