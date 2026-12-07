"use client"

import { useCallback, useState } from "react"

import {
  DEFAULT_CANVAS_TOOL,
  type ActiveCanvasTool,
  type CanvasToolId,
} from "@/lib/canvas-tools"

export interface CanvasToolState {
  /** The active tool (the library is a panel, not an active tool). */
  tool: ActiveCanvasTool
  /** Keep the tool active after placing a shape or a connection. */
  isLocked: boolean
  isLibraryOpen: boolean
  /** Picks a tool; the library tool opens or closes its panel instead. */
  selectTool: (tool: CanvasToolId) => void
  toggleLock: () => void
  closeLibrary: () => void
  /** Called after a shape or a connection is placed. */
  finishPlacing: () => void
}

/** Local, per-user tool state of the canvas (nothing here is shared). */
export function useCanvasTool(): CanvasToolState {
  const [tool, setTool] = useState<ActiveCanvasTool>(DEFAULT_CANVAS_TOOL)
  const [isLocked, setIsLocked] = useState(false)
  const [isLibraryOpen, setIsLibraryOpen] = useState(false)

  const selectTool = useCallback((next: CanvasToolId) => {
    if (next === "library") setIsLibraryOpen((open) => !open)
    else setTool(next)
  }, [])

  const toggleLock = useCallback(() => setIsLocked((locked) => !locked), [])
  const closeLibrary = useCallback(() => setIsLibraryOpen(false), [])

  const finishPlacing = useCallback(() => {
    if (!isLocked) setTool(DEFAULT_CANVAS_TOOL)
  }, [isLocked])

  return {
    tool,
    isLocked,
    isLibraryOpen,
    selectTool,
    toggleLock,
    closeLibrary,
    finishPlacing,
  }
}
