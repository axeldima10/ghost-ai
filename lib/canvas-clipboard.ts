import { readHierarchy } from "@/lib/canvas-zones"
import { parseCanvasSnapshot, toCanvasSnapshot } from "@/lib/canvas-snapshot"
import { DUPLICATE_OFFSET, duplicateItems } from "@/lib/selection-edits"
import type { CanvasEdge, CanvasNode, CanvasSnapshot } from "@/types/canvas"

/**
 * Copy / paste of canvas items (spec 43). The copied items go to the system
 * clipboard as JSON tagged with `CLIPBOARD_FORMAT`, so they paste in another
 * tab or another project; pasted text is validated like a saved canvas
 * (`parseCanvasSnapshot`) before anything is added.
 */

export const CLIPBOARD_FORMAT = "ghost-ai/canvas@1"

interface ClipboardPayload {
  format: typeof CLIPBOARD_FORMAT
  snapshot: CanvasSnapshot
}

/**
 * The clipboard text for the selected nodes and the edges between them.
 * Items whose zone is not copied are lifted out of it, at the place they
 * are drawn, so the copy never points at a zone it does not hold. Null when
 * no node is selected.
 */
export function copySelection(
  nodes: readonly CanvasNode[],
  edges: readonly CanvasEdge[],
): string | null {
  const chosen = nodes.filter((node) => node.selected)
  if (chosen.length === 0) return null
  const ids = new Set(chosen.map((node) => node.id))
  const { absolute } = readHierarchy(nodes)
  const lifted = chosen.map((node): CanvasNode => {
    if (!node.parentId || ids.has(node.parentId)) return node
    const copy = { ...node, position: absolute.get(node.id) ?? node.position }
    delete copy.parentId
    return copy
  })
  const between = edges.filter((edge) => ids.has(edge.source) && ids.has(edge.target))
  const payload: ClipboardPayload = {
    format: CLIPBOARD_FORMAT,
    snapshot: toCanvasSnapshot(lifted, between),
  }
  return JSON.stringify(payload)
}

/** The canvas items in clipboard text, or null when it holds none (or is invalid). */
export function readClipboard(text: string): CanvasSnapshot | null {
  if (!text.includes(CLIPBOARD_FORMAT)) return null
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return null
  }
  if (typeof value !== "object" || value === null) return null
  const { format, snapshot } = value as Record<string, unknown>
  if (format !== CLIPBOARD_FORMAT) return null
  const parsed = parseCanvasSnapshot(snapshot)
  return parsed && parsed.nodes.length > 0 ? parsed : null
}

/**
 * Fresh copies of clipboard items for the `count`-th paste (1, 2, …): each
 * paste lands `DUPLICATE_OFFSET` further down and right, so repeated pastes
 * never stack exactly. Copies are selected and unlocked, with new IDs.
 */
export function pastedItems(
  snapshot: CanvasSnapshot,
  count: number,
): { nodes: CanvasNode[]; edges: CanvasEdge[] } {
  const shift = Math.max(0, count - 1) * DUPLICATE_OFFSET
  const shifted = snapshot.nodes.map((node) =>
    node.parentId
      ? node
      : { ...node, position: { x: node.position.x + shift, y: node.position.y + shift } },
  )
  return duplicateItems(shifted, snapshot.edges)
}
