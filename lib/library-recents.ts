import { libraryItemOf } from "@/lib/component-library"

/**
 * The components this user placed most recently from the library, newest
 * first, as library item IDs (`kind:cache`, `tech:redis`). Per browser
 * (`localStorage`), never shared. A small external store read with
 * `useSyncExternalStore`, like the canvas preferences.
 */

const STORAGE_KEY = "ghost-library-recent"

/** How many recent items the library shows. */
export const MAX_RECENT_ITEMS = 8

const EMPTY: readonly string[] = []

function readStored(): readonly string[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return EMPTY
    const value: unknown = JSON.parse(raw)
    if (!Array.isArray(value)) return EMPTY
    return value
      .filter((id): id is string => typeof id === "string" && libraryItemOf(id) !== undefined)
      .slice(0, MAX_RECENT_ITEMS)
  } catch {
    return EMPTY
  }
}

let current: readonly string[] | null = null
const listeners = new Set<() => void>()

function emit() {
  listeners.forEach((listener) => listener())
}

export function getRecentLibraryItems(): readonly string[] {
  current ??= readStored()
  return current
}

export function getServerRecentLibraryItems(): readonly string[] {
  return EMPTY
}

/** Moves `id` to the front of the recent items. */
export function addRecentLibraryItem(id: string) {
  const recent = getRecentLibraryItems()
  if (recent[0] === id) return
  current = [id, ...recent.filter((other) => other !== id)].slice(0, MAX_RECENT_ITEMS)
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(current))
  } catch {
    // Storage unavailable: the list still updates for this visit.
  }
  emit()
}

function onStorage(event: StorageEvent) {
  if (event.key !== STORAGE_KEY) return
  current = readStored()
  emit()
}

export function subscribeRecentLibraryItems(listener: () => void): () => void {
  listeners.add(listener)
  if (listeners.size === 1) window.addEventListener("storage", onStorage)
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) window.removeEventListener("storage", onStorage)
  }
}
