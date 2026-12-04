/**
 * Cursor colors: the accent (text) colors of the canvas node palette in
 * `context/ui-context.md`, plus the brand cyan. All read well on the dark canvas.
 */
export const CURSOR_COLORS = [
  "#52A8FF", // blue
  "#BF7AF0", // purple
  "#FF990A", // orange
  "#FF6166", // red
  "#F75F8F", // pink
  "#62C073", // green
  "#0AC7B4", // teal
  "#00C8D4", // brand cyan
] as const

export type CursorColor = (typeof CURSOR_COLORS)[number]

/**
 * The cursor color for a user. Deterministic: the same user ID always maps to
 * the same color, on every device and session (FNV-1a hash of the ID).
 */
export function getCursorColor(userId: string): CursorColor {
  let hash = 0x811c9dc5
  for (let index = 0; index < userId.length; index++) {
    hash ^= userId.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  return CURSOR_COLORS[(hash >>> 0) % CURSOR_COLORS.length]
}
