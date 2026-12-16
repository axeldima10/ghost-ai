import {
  DEFAULT_NODE_DISPLAY,
  DEFAULT_NODE_TEXT_SIZE,
  NODE_DISPLAYS,
  NODE_TEXT_SIZES,
  type CanvasNodeData,
  type NodeDisplay,
  type NodeTextSize,
} from "@/types/canvas"

/**
 * The optional editing fields of a node set from the properties panel
 * (since 39): its label size and whether it is locked, and how it is drawn
 * (since 37a). Absent fields mean medium text, unlocked and drawn as its
 * shape, so they are stored only when they differ.
 */
export type NodeAppearance = Pick<CanvasNodeData, "textSize" | "locked" | "display">

export function isNodeDisplay(value: unknown): value is NodeDisplay {
  return NODE_DISPLAYS.some((display) => display === value)
}

export function isNodeTextSize(value: unknown): value is NodeTextSize {
  return NODE_TEXT_SIZES.some((size) => size === value)
}

/**
 * Validates stored fields strictly: a known text size, a boolean lock and a
 * known display. The defaults (medium, unlocked, shape) are left out. Null
 * when a field is invalid.
 */
export function parseNodeAppearance(
  data: Record<string, unknown>,
): NodeAppearance | null {
  const { textSize, locked, display } = data
  if (textSize !== undefined && !isNodeTextSize(textSize)) return null
  if (locked !== undefined && typeof locked !== "boolean") return null
  if (display !== undefined && !isNodeDisplay(display)) return null
  return nodeAppearanceOf({
    textSize: isNodeTextSize(textSize) ? textSize : undefined,
    locked: locked === true,
    display: isNodeDisplay(display) ? display : undefined,
  })
}

/**
 * The fields of a live node as they are saved: unknown values and the
 * defaults are dropped, so plain nodes save exactly as before.
 */
export function nodeAppearanceOf(data: NodeAppearance): NodeAppearance {
  return {
    ...(isNodeTextSize(data.textSize) &&
      data.textSize !== DEFAULT_NODE_TEXT_SIZE && { textSize: data.textSize }),
    ...(data.locked === true && { locked: true }),
    ...(isNodeDisplay(data.display) &&
      data.display !== DEFAULT_NODE_DISPLAY && { display: data.display }),
  }
}

/**
 * How a node is drawn: as an icon only when it asks to and has a kind to
 * take the icon from (a node whose kind was removed falls back to its shape).
 */
export function nodeDisplayOf(
  data: Pick<CanvasNodeData, "display">,
  hasKind: boolean,
): NodeDisplay {
  return hasKind && data.display === "icon" ? "icon" : DEFAULT_NODE_DISPLAY
}

/**
 * Whether a node is locked (only `true` counts). Takes any node's data:
 * only components can be locked.
 */
export function isNodeLocked(data: object | undefined): boolean {
  return (data as Pick<CanvasNodeData, "locked"> | undefined)?.locked === true
}

/** Smallest and largest icon tile (icon display), in pixels. */
const ICON_TILE_MIN = 32
const ICON_TILE_MAX = 112

/**
 * Side of the icon tile of a node shown as an icon (37a): the node's
 * width, or half its height (the rest holds two lines of label and the
 * subtitle), within 32–112px.
 */
export function iconTileSize(width = 144, height = 144): number {
  const side = Math.min(width, height * 0.5)
  return Math.round(Math.min(ICON_TILE_MAX, Math.max(ICON_TILE_MIN, side)))
}
