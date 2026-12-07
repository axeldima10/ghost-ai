"use client"

import { useCallback, useSyncExternalStore } from "react"

import {
  clearPendingStart,
  parsePendingStart,
  readPendingStartRaw,
  subscribePendingStart,
  type PendingStart,
} from "@/lib/pending-start"

/**
 * The first step a project created from the home asked for (a prompt for the
 * AI or a starter template), or null. Read from sessionStorage after
 * hydration (null on the server), so the first render matches the HTML.
 */
export function usePendingStart(projectId: string): {
  pending: PendingStart | null
  clear: () => void
} {
  const raw = useSyncExternalStore(
    subscribePendingStart,
    () => readPendingStartRaw(projectId),
    () => null,
  )
  const clear = useCallback(() => clearPendingStart(projectId), [projectId])
  return { pending: parsePendingStart(raw), clear }
}
