"use client"

import { useEffect } from "react"

import type { ReactFlowInstance } from "@xyflow/react"

import type { CanvasEdge, CanvasNode } from "@/types/canvas"

/** Zoom moves are short and eased, matching the control bar. */
export const ZOOM_ANIMATION = { duration: 200 }

export interface KeyboardShortcutsOptions {
  reactFlow: ReactFlowInstance<CanvasNode, CanvasEdge>
  onUndo: () => void
  onRedo: () => void
}

/** True while the user is typing in an input, textarea or editable text field. */
function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  )
}

/**
 * Canvas shortcuts on `window`: `+`/`=` zoom in, `-` zoom out,
 * Cmd/Ctrl+Z undo, Cmd/Ctrl+Shift+Z and Cmd/Ctrl+Y redo. Ignored while
 * typing, so labels keep their own text editing keys.
 */
export function useKeyboardShortcuts({
  reactFlow,
  onUndo,
  onRedo,
}: KeyboardShortcutsOptions) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || isEditableTarget(event.target)) return

      const key = event.key.toLowerCase()
      const modifier = event.metaKey || event.ctrlKey

      if (modifier && !event.altKey) {
        if (key === "z") {
          event.preventDefault()
          if (event.shiftKey) onRedo()
          else onUndo()
        } else if (key === "y" && !event.shiftKey) {
          event.preventDefault()
          onRedo()
        }
        return
      }

      // Plain keys only: Ctrl/Cmd with +/- stays the browser's page zoom.
      if (event.altKey) return
      if (key === "+" || key === "=") {
        event.preventDefault()
        void reactFlow.zoomIn(ZOOM_ANIMATION)
      } else if (key === "-") {
        event.preventDefault()
        void reactFlow.zoomOut(ZOOM_ANIMATION)
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [reactFlow, onUndo, onRedo])
}
