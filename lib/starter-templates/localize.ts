import { isComponentNode, isNoteNode, isTextNode, isZoneNode } from "@/lib/canvas-nodes"
import type { CanvasTemplate } from "@/lib/starter-templates/types"
import type { CanvasEdge, CanvasNode, CanvasSnapshot } from "@/types/canvas"

/**
 * Translates one of a template's canvas message keys: `key` is relative to
 * `editor.templates.items.<messageKey>.canvas`.
 */
export type TemplateText = (key: string) => string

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
 * zone title, note and connection action / note is looked up with `text`.
 * Technologies and protocols stay as they are (catalog IDs).
 */
export function localizeTemplate(template: CanvasTemplate, text: TemplateText): CanvasSnapshot {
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
        label: data.label && text(data.label),
        ...(data.note && { note: oneLine(text(data.note)) }),
      },
    }
  })
  return { nodes, edges }
}
