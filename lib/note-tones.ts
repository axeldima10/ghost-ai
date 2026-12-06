import type { NoteTone } from "@/types/canvas"

/** The three colors a note tone is drawn with, as CSS values. */
export interface NoteColors {
  fill: string
  stroke: string
  text: string
}

/**
 * A note tone's colors (spec 40) as CSS variable references, per theme in
 * `app/globals.css` (`--note-<tone>-fill`, `-stroke`, `-text`): info is
 * neutral, trade-off amber, risk red and decision violet. Use them in
 * `style`, never in SVG presentation attributes.
 */
export function noteColors(tone: NoteTone): NoteColors {
  return {
    fill: `var(--note-${tone}-fill)`,
    stroke: `var(--note-${tone}-stroke)`,
    text: `var(--note-${tone}-text)`,
  }
}
