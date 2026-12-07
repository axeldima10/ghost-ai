/**
 * How this user sees the canvas: the drawing style (Sketch / Clean), the
 * background grid (dots / lines / none) and snap to grid (spec 43). View preferences only, stored per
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
  /** Dragged and drawn items snap to the 24px grid. */
  snap: boolean
}

/** What the server renders and hydration starts from. */
export const DEFAULT_CANVAS_PREFERENCES: CanvasPreferences = {
  style: "sketch",
  grid: "dots",
  snap: false,
}

const STORAGE_KEYS = {
  style: "ghost-canvas-style",
  grid: "ghost-canvas-grid",
  snap: "ghost-canvas-snap",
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
    const snap = window.localStorage.getItem(STORAGE_KEYS.snap)
    return {
      style: isCanvasStyle(style) ? style : DEFAULT_CANVAS_PREFERENCES.style,
      grid: isCanvasGrid(grid) ? grid : DEFAULT_CANVAS_PREFERENCES.grid,
      snap: snap === null ? DEFAULT_CANVAS_PREFERENCES.snap : snap === "true",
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
    window.localStorage.setItem(STORAGE_KEYS[key], String(value))
  } catch {
    // Storage unavailable: the choice still applies for this visit.
  }
  emit()
}

/** Another tab changed a preference. */
function onStorage(event: StorageEvent) {
  if (!Object.values(STORAGE_KEYS).some((key) => key === event.key)) return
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
