import {
  DEFAULT_NODE_COLOR,
  LEGACY_NODE_FILLS,
  NODE_COLOR_NAMES,
  type NodeColor,
} from "@/types/canvas"

/**
 * The palette name of a stored node color. Accepts a name, or a legacy fill
 * hex (any letter case) written before colors were stored as names. Null for
 * anything else.
 */
export function toNodeColorName(value: unknown): NodeColor | null {
  if (typeof value !== "string") return null
  const name = NODE_COLOR_NAMES.find((color) => color === value)
  if (name) return name
  const hex = value.toUpperCase()
  return (
    NODE_COLOR_NAMES.find((color) => LEGACY_NODE_FILLS[color] === hex) ?? null
  )
}

/** Like `toNodeColorName`, falling back to the default color. */
export function nodeColorOf(value: unknown): NodeColor {
  return toNodeColorName(value) ?? DEFAULT_NODE_COLOR
}

/** The three colors a palette entry is drawn with, as CSS values. */
export interface NodePalette {
  fill: string
  stroke: string
  text: string
}

/**
 * The palette entry's colors as CSS variable references. They resolve per
 * theme (`app/globals.css`), so nothing needs re-rendering when the theme
 * changes. Use them in `style`, never in SVG presentation attributes.
 */
export function nodePalette(color: NodeColor): NodePalette {
  return {
    fill: `var(--node-${color}-fill)`,
    stroke: `var(--node-${color}-stroke)`,
    text: `var(--node-${color}-text)`,
  }
}
