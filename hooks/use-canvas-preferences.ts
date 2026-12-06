"use client"

import { useSyncExternalStore } from "react"

import {
  getCanvasPreferences,
  getServerCanvasPreferences,
  subscribeCanvasPreferences,
  type CanvasPreferences,
} from "@/lib/canvas-preferences"

/**
 * This user's canvas view preferences (Sketch / Clean, grid). The server
 * render and hydration use the defaults, then the stored values follow.
 */
export function useCanvasPreferences(): CanvasPreferences {
  return useSyncExternalStore(
    subscribeCanvasPreferences,
    getCanvasPreferences,
    getServerCanvasPreferences,
  )
}
