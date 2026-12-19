import { isComponentNode, isNoteNode, isTextNode, isZoneNode } from "@/lib/canvas-nodes"
import type { CanvasTemplate } from "@/lib/starter-templates/types"
import { technologyName } from "@/lib/technologies"
import type { CanvasEdge, CanvasNode, CanvasSnapshot } from "@/types/canvas"

/**
 * Translates one of a template's canvas message keys: `key` is relative to
 * `editor.templates.items.<messageKey>.canvas`. `values` holds the product
 * name of each component under its ID, so a sentence can name the product in
 * use ("{messageStore}, partitioned by conversation", spec 51).
 */
export type TemplateText = (key: string, values: Record<string, string>) => string

/** The product name of every component that has a technology, by local ID. */
export function templateTechnologies(template: Pick<CanvasTemplate, "nodes">): Record<string, string> {
  return Object.fromEntries(
    template.nodes.flatMap((node) =>
      isComponentNode(node) && node.data.tech ? [[node.id, technologyName(node.data.tech)] as const] : [],
    ),
  )
}

/**
 * One-line fields (a component's description, a connection's note) are
 * saved with their whitespace collapsed, non-breaking spaces included; do
 * the same here so the imported text is exactly what gets saved.
 */
function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim()
}

/**
 * The template as canvas content in one language: every label, description,
 * zone title, note and connection note is looked up with `translate`.
 * Technologies, protocols and connection labels (requests) stay as they are.
 */
export function localizeTemplate(
  template: Pick<CanvasTemplate, "nodes" | "edges">,
  translate: TemplateText,
): CanvasSnapshot {
  const values = templateTechnologies(template)
  const text = (key: string) => translate(key, values)
  const nodes = template.nodes.map((node): CanvasNode => {
    if (isComponentNode(node)) {
      const { label, description } = node.data
      return {
        ...node,
        data: {
          ...node.data,
          label: text(label),
          ...(description && { description: oneLine(text(description)) }),
        },
      }
    }
    if (isZoneNode(node)) return { ...node, data: { ...node.data, label: text(node.data.label) } }
    if (isNoteNode(node)) return { ...node, data: { ...node.data, text: text(node.data.text) } }
    if (isTextNode(node)) return { ...node, data: { ...node.data, text: text(node.data.text) } }
    return node
  })
  const edges = template.edges.map((edge): CanvasEdge => {
    const data = edge.data ?? { label: "" }
    return {
      ...edge,
      data: {
        ...data,
        ...(data.note && { note: oneLine(text(data.note)) }),
      },
    }
  })
  return { nodes, edges }
}
