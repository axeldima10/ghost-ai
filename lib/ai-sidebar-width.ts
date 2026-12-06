/**
 * Width of the AI sidebar, remembered per browser in localStorage. A small
 * external store (`useSyncExternalStore`), so the server render and the
 * first client render agree on the default and the stored width follows.
 */

export const AI_SIDEBAR_MIN_WIDTH = 320
export const AI_SIDEBAR_MAX_WIDTH = 520
export const AI_SIDEBAR_DEFAULT_WIDTH = 380

const STORAGE_KEY = "ghost-ai-sidebar-width"

export function clampAiSidebarWidth(width: number): number {
  return Math.round(
    Math.min(AI_SIDEBAR_MAX_WIDTH, Math.max(AI_SIDEBAR_MIN_WIDTH, width)),
  )
}

let current: number | null = null
const listeners = new Set<() => void>()

function readStored(): number {
  try {
    const stored = Number(window.localStorage.getItem(STORAGE_KEY))
    return Number.isFinite(stored) && stored > 0
      ? clampAiSidebarWidth(stored)
      : AI_SIDEBAR_DEFAULT_WIDTH
  } catch {
    return AI_SIDEBAR_DEFAULT_WIDTH
  }
}

export function getAiSidebarWidth(): number {
  current ??= readStored()
  return current
}

export function getServerAiSidebarWidth(): number {
  return AI_SIDEBAR_DEFAULT_WIDTH
}

/** Sets the width; `persist` writes it to localStorage (end of a drag). */
export function setAiSidebarWidth(width: number, persist = true) {
  current = clampAiSidebarWidth(width)
  if (persist) {
    try {
      window.localStorage.setItem(STORAGE_KEY, String(current))
    } catch {
      // Storage unavailable: the width still applies for this visit.
    }
  }
  listeners.forEach((listener) => listener())
}

export function subscribeAiSidebarWidth(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
