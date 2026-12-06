import type { NodeShape } from "@/types/canvas"

/**
 * The canvas tools, in tool-bar order. One table for the tool bar, the
 * keyboard shortcuts (`useKeyboardShortcuts`) and the shortcuts sheet, so
 * they never drift apart. `key` is the letter shortcut, `digit` the number.
 */
export const CANVAS_TOOLS = [
  { id: "select", key: "v", digit: "1" },
  { id: "hand", key: "h", digit: "2" },
  { id: "library", key: "k", digit: "3" },
  { id: "rectangle", key: "r", digit: "4", shape: "rectangle" },
  { id: "diamond", key: "d", digit: "5", shape: "diamond" },
  { id: "ellipse", key: "o", digit: "6", shape: "circle" },
  { id: "cylinder", key: "c", digit: "7", shape: "cylinder" },
  { id: "connector", key: "a", digit: "8" },
  // Free text and sticky notes (spec 40).
  { id: "text", key: "t", digit: "9" },
  { id: "note", key: "n", digit: "0" },
] as const satisfies readonly CanvasToolDefinition[]

interface CanvasToolDefinition {
  id: string
  key: string
  digit: string
  /** The node shape a shape tool draws. */
  shape?: NodeShape
  unavailable?: boolean
}

export type CanvasToolId = (typeof CANVAS_TOOLS)[number]["id"]

export type CanvasTool = (typeof CANVAS_TOOLS)[number]

/**
 * Tools that stay active: every tool but the library, which opens a panel
 * instead (spec 37) and leaves the active tool unchanged.
 */
export type ActiveCanvasTool = Exclude<CanvasToolId, "library">

/** Toggles "keep the tool active after placing". */
export const TOOL_LOCK_KEY = "q"

export const DEFAULT_CANVAS_TOOL: ActiveCanvasTool = "select"

const SHAPE_BY_TOOL: Partial<Record<CanvasToolId, NodeShape>> =
  Object.fromEntries(
    CANVAS_TOOLS.flatMap((tool) =>
      "shape" in tool ? [[tool.id, tool.shape]] : [],
    ),
  )

/** The tools that place free text or a note with a click (spec 40). */
export function isTextTool(tool: CanvasToolId): tool is "text" | "note" {
  return tool === "text" || tool === "note"
}

/** The node shape a shape tool draws, or null for other tools. */
export function shapeOfTool(tool: CanvasToolId): NodeShape | null {
  return SHAPE_BY_TOOL[tool] ?? null
}

export function isToolAvailable(tool: CanvasTool): boolean {
  return !("unavailable" in tool && tool.unavailable)
}

/**
 * The tool for a key press: its letter (layout-aware, `event.key`) or its
 * number. Numbers are matched on `event.code` too, so they work on layouts
 * where the top row needs Shift (AZERTY), unless the key typed is a zoom key
 * (`-` is on the 6 key there).
 */
export function toolForKey(event: {
  key: string
  code: string
  shiftKey: boolean
}): CanvasTool | null {
  const key = event.key.toLowerCase()
  for (const tool of CANVAS_TOOLS) {
    if (!event.shiftKey && key === tool.key) return tool
    if (key === tool.digit) return tool
    if (
      event.code === `Digit${tool.digit}` &&
      !["-", "+", "="].includes(event.key)
    ) {
      return tool
    }
  }
  return null
}
