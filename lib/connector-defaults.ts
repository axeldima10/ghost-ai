import { isArrowHead, isEdgeRouting, isEdgeStroke } from "@/lib/edge-details"
import type { CanvasEdgeData } from "@/types/canvas"

/**
 * The connector style this user last chose (routing, stroke, arrowheads),
 * copied onto every new edge, like Excalidraw. Per browser
 * (`localStorage`), never shared or stored in the diagram. Only values the
 * user actually picked are kept: an unset stroke or arrowheads still follow
 * the edge's flow. A small external store read with `useSyncExternalStore`,
 * like the canvas preferences. Written by the properties panel (spec 39)
 * through `rememberConnectorStyle`.
 */
export type ConnectorStyle = Pick<CanvasEdgeData, "routing" | "stroke" | "arrowheads">

const STORAGE_KEY = "ghost-connector-style"

const EMPTY: ConnectorStyle = {}

function parseStyle(value: unknown): ConnectorStyle {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return EMPTY
  }
  const { routing, stroke, arrowheads } = value as Record<string, unknown>
  const heads =
    typeof arrowheads === "object" && arrowheads !== null
      ? (arrowheads as Record<string, unknown>)
      : undefined
  return {
    ...(isEdgeRouting(routing) && { routing }),
    ...(isEdgeStroke(stroke) && { stroke }),
    ...(heads &&
      isArrowHead(heads.start) &&
      isArrowHead(heads.end) && { arrowheads: { start: heads.start, end: heads.end } }),
  }
}

function readStored(): ConnectorStyle {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    return raw ? parseStyle(JSON.parse(raw)) : EMPTY
  } catch {
    return EMPTY
  }
}

let current: ConnectorStyle | null = null
const listeners = new Set<() => void>()

function emit() {
  listeners.forEach((listener) => listener())
}

export function getConnectorStyle(): ConnectorStyle {
  current ??= readStored()
  return current
}

export function getServerConnectorStyle(): ConnectorStyle {
  return EMPTY
}

/** Remembers the style the user just picked on an edge, for the next ones. */
export function rememberConnectorStyle(style: ConnectorStyle) {
  current = parseStyle({ ...getConnectorStyle(), ...style })
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(current))
  } catch {
    // Storage unavailable: the choice still applies for this visit.
  }
  emit()
}

function onStorage(event: StorageEvent) {
  if (event.key !== STORAGE_KEY) return
  current = readStored()
  emit()
}

export function subscribeConnectorStyle(listener: () => void): () => void {
  listeners.add(listener)
  if (listeners.size === 1) window.addEventListener("storage", onStorage)
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) window.removeEventListener("storage", onStorage)
  }
}
