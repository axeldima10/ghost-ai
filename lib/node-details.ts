import {
  COMPONENT_KINDS,
  MAX_NODE_DESCRIPTION_LENGTH,
  MAX_NODE_TECH_LENGTH,
  type CanvasNodeData,
  type ComponentKind,
} from "@/types/canvas"

/**
 * The optional system design fields of a node (since 37): what it is, the
 * technology implementing it and one line of detail. Plain shapes have none.
 */
export type NodeDetails = Pick<CanvasNodeData, "kind" | "tech" | "description">

export function isComponentKind(value: unknown): value is ComponentKind {
  return COMPONENT_KINDS.some((kind) => kind === value)
}

/** Collapses whitespace and trims; the text stored for `tech` / `description`. */
function cleanText(value: string): string {
  return value.replace(/\s+/g, " ").trim()
}

/**
 * Validates stored details strictly: a known kind, and texts within their
 * limits. Absent and empty fields are left out. Null when a field is invalid.
 */
export function parseNodeDetails(data: Record<string, unknown>): NodeDetails | null {
  const { kind, tech, description } = data
  if (kind !== undefined && !isComponentKind(kind)) return null
  if (tech !== undefined && typeof tech !== "string") return null
  if (description !== undefined && typeof description !== "string") return null
  const techText = tech === undefined ? "" : cleanText(tech)
  const descriptionText = description === undefined ? "" : cleanText(description)
  if (techText.length > MAX_NODE_TECH_LENGTH) return null
  if (descriptionText.length > MAX_NODE_DESCRIPTION_LENGTH) return null
  return {
    ...(kind !== undefined && { kind }),
    ...(techText && { tech: techText }),
    ...(descriptionText && { description: descriptionText }),
  }
}

/**
 * The details of a live node as they are saved: an unknown kind is dropped
 * and texts are cut to their limits, so what is written always parses back.
 */
export function nodeDetailsOf(data: NodeDetails): NodeDetails {
  const tech = typeof data.tech === "string" ? cleanText(data.tech) : ""
  const description =
    typeof data.description === "string" ? cleanText(data.description) : ""
  return {
    ...(isComponentKind(data.kind) && { kind: data.kind }),
    ...(tech && { tech: tech.slice(0, MAX_NODE_TECH_LENGTH).trim() }),
    ...(description && {
      description: description.slice(0, MAX_NODE_DESCRIPTION_LENGTH).trim(),
    }),
  }
}
