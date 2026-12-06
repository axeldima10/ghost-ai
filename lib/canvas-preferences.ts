/**
 * How this user sees the canvas: the drawing style (Sketch / Clean) and the
 * background grid (dots / lines / none). View preferences only, stored per
 * browser in localStorage: never in the diagram, never synced to
 * collaborators. A small external store read with `useSyncExternalStore`.
 */

export const CANVAS_STYLES = ["sketch", "clean"] as const
export type CanvasStyle = (typeof CANVAS_STYLES)[number]

export const CANVAS_GRIDS = ["dots", "lines", "none"] as const
export type CanvasGrid = (typeof CANVAS_GRIDS)[number]

export interface CanvasPreferences {
  style: CanvasStyle
  grid: CanvasGrid
}

/** What the server renders and hydration starts from. */
export const DEFAULT_CANVAS_PREFERENCES: CanvasPreferences = {
  style: "sketch",
  grid: "dots",
}

const STORAGE_KEYS = {
  style: "ghost-canvas-style",
  grid: "ghost-canvas-grid",
} as const satisfies Record<keyof CanvasPreferences, string>

export function isCanvasStyle(value: unknown): value is CanvasStyle {
  return CANVAS_STYLES.some((style) => style === value)
}

export function isCanvasGrid(value: unknown): value is CanvasGrid {
  return CANVAS_GRIDS.some((grid) => grid === value)
}

function readStored(): CanvasPreferences {
  try {
    const style = window.localStorage.getItem(STORAGE_KEYS.style)
    const grid = window.localStorage.getItem(STORAGE_KEYS.grid)
    return {
      style: isCanvasStyle(style) ? style : DEFAULT_CANVAS_PREFERENCES.style,
      grid: isCanvasGrid(grid) ? grid : DEFAULT_CANVAS_PREFERENCES.grid,
    }
  } catch {
    return DEFAULT_CANVAS_PREFERENCES
  }
}

let current: CanvasPreferences | null = null
const listeners = new Set<() => void>()

function emit() {
  listeners.forEach((listener) => listener())
}

export function getCanvasPreferences(): CanvasPreferences {
  current ??= readStored()
  return current
}

export function getServerCanvasPreferences(): CanvasPreferences {
  return DEFAULT_CANVAS_PREFERENCES
}

/** Saves one preference and applies it right away. */
export function setCanvasPreference<K extends keyof CanvasPreferences>(
  key: K,
  value: CanvasPreferences[K],
) {
  const preferences = getCanvasPreferences()
  if (preferences[key] === value) return
  current = { ...preferences, [key]: value }
  try {
    window.localStorage.setItem(STORAGE_KEYS[key], value)
  } catch {
    // Storage unavailable: the choice still applies for this visit.
  }
  emit()
}

/** Another tab changed a preference. */
function onStorage(event: StorageEvent) {
  if (event.key !== STORAGE_KEYS.style && event.key !== STORAGE_KEYS.grid) {
    return
  }
  current = readStored()
  emit()
}

export function subscribeCanvasPreferences(listener: () => void): () => void {
  listeners.add(listener)
  if (listeners.size === 1) window.addEventListener("storage", onStorage)
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) window.removeEventListener("storage", onStorage)
  }
}
