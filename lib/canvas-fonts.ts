import { getCanvasPreferences, type CanvasStyle } from "@/lib/canvas-preferences"
import type { CanvasFont } from "@/types/canvas"

/**
 * Fonts of canvas elements (spec 50): an element's own `font`, else its
 * canvas style's (Sketch is hand-drawn, Clean is normal).
 */
export function resolvedFont(font: CanvasFont | undefined, style: CanvasStyle): CanvasFont {
  return font ?? (style === "sketch" ? "hand" : "normal")
}

/**
 * The Tailwind family class of a font. `code` is set slightly tighter, so
 * its wide letters fit the same boxes (a size class would fight the
 * element's own size classes in `cn`).
 */
export const FONT_CLASS: Record<CanvasFont, string> = {
  hand: "font-sketch",
  normal: "font-sans",
  code: "font-mono tracking-[-0.03em]",
}

/** The family class for an element: its font, or its style's. */
export function fontClassOf(font: CanvasFont | undefined, style: CanvasStyle): string {
  return FONT_CLASS[resolvedFont(font, style)]
}

/**
 * The `font` field a new element gets from the user's default (spec 50):
 * nothing when the default follows the style.
 */
export function newElementFont(): { font?: CanvasFont } {
  const { font } = getCanvasPreferences()
  return font === "auto" ? {} : { font }
}
