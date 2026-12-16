"use client"

import { useEffect, useRef } from "react"

import type { ReactFlowInstance } from "@xyflow/react"

import {
  isToolAvailable,
  TOOL_LOCK_KEY,
  toolForKey,
  type CanvasToolId,
} from "@/lib/canvas-tools"
import { matchesShortcut } from "@/lib/shortcuts"
import type { CanvasEdge, CanvasNode } from "@/types/canvas"

/** Zoom moves are short and eased, matching the control bar. */
export const ZOOM_ANIMATION = { duration: 200 }

export interface KeyboardShortcutsOptions {
  reactFlow: ReactFlowInstance<CanvasNode, CanvasEdge>
  onUndo: () => void
  onRedo: () => void
  /** A tool's letter or number was pressed (`CANVAS_TOOLS`). */
  onTool?: (tool: CanvasToolId) => void
  /** `Q`: keep the tool active after placing. */
  onToggleLock?: () => void
  /** `Escape` outside text fields and dialogs. */
  onEscape?: () => void
  /** Cmd/Ctrl+D: duplicate the selection. */
  onDuplicate?: () => void
  /** Cmd/Ctrl+G: group the selection into a zone (spec 40). */
  onGroup?: () => void
  /** Cmd/Ctrl+Shift+G: ungroup the selected zones (spec 40). */
  onUngroup?: () => void
  /** `?`: the shortcuts sheet (spec 43). */
  onShowShortcuts?: () => void
  /** `I`: opens or closes the Ghost AI sidebar (spec 43). */
  onToggleAi?: () => void
  /** Shift+S: snap to grid on or off (spec 43). */
  onToggleSnap?: () => void
  /** `P`: opens the play menu, lesson or request path (specs 47 and 47a). */
  onPlay?: () => void
  /** `L`: starts the lesson (spec 47a). */
  onLesson?: () => void
  /**
   * False while the canvas is read-only (play mode, spec 47): no shortcut is
   * handled here then; play mode has its own keys.
   */
  enabled?: boolean
}

/** True while the user is typing in an input, textarea or editable text field. */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  )
}

/** A dialog or menu is open: its keys are its own. */
export function isOverlayOpen(): boolean {
  return (
    document.querySelector(
      "[role='dialog'], [role='alertdialog'], [role='menu']",
    ) !== null
  )
}

/**
 * Canvas shortcuts on `window`, matched against the one shortcuts table
 * (`lib/shortcuts.ts`, also behind the shortcuts sheet): zoom, undo / redo,
 * duplicate (instead of the browser's bookmark), group / ungroup (instead of
 * the browser's find next / previous), the sheet (`?`), the AI sidebar
 * (`I`), snap to grid, each tool's letter and number, `Q` tool lock and
 * `Escape`. Ignored while typing, so labels keep their own text editing
 * keys; plain keys are also ignored while a dialog or menu is open.
 */
export function useKeyboardShortcuts(options: KeyboardShortcutsOptions) {
  const { reactFlow } = options
  // Latest callbacks, so the listener is attached once.
  const handlers = useRef(options)
  useEffect(() => {
    handlers.current = options
  })

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const current = handlers.current
      if (current.enabled === false) return
      if (event.defaultPrevented || isEditableTarget(event.target)) return
      const modifier = event.metaKey || event.ctrlKey

      if (modifier && !event.altKey) {
        if (matchesShortcut(event, "undo")) {
          event.preventDefault()
          current.onUndo()
        } else if (matchesShortcut(event, "redo")) {
          event.preventDefault()
          current.onRedo()
        } else if (matchesShortcut(event, "duplicate") && !event.repeat && !isOverlayOpen()) {
          event.preventDefault()
          current.onDuplicate?.()
        } else if (matchesShortcut(event, "group") && !event.repeat && !isOverlayOpen()) {
          event.preventDefault()
          current.onGroup?.()
        } else if (matchesShortcut(event, "ungroup") && !event.repeat && !isOverlayOpen()) {
          event.preventDefault()
          current.onUngroup?.()
        }
        return
      }

      // Plain keys only: Ctrl/Cmd with +/- stays the browser's page zoom.
      if (event.altKey) return
      if (matchesShortcut(event, "zoomIn")) {
        event.preventDefault()
        void reactFlow.zoomIn(ZOOM_ANIMATION)
        return
      }
      if (matchesShortcut(event, "zoomOut")) {
        event.preventDefault()
        void reactFlow.zoomOut(ZOOM_ANIMATION)
        return
      }

      if (event.repeat || isOverlayOpen()) return
      if (event.key === "Escape") {
        current.onEscape?.()
        return
      }
      if (matchesShortcut(event, "shortcuts")) {
        event.preventDefault()
        current.onShowShortcuts?.()
        return
      }
      if (matchesShortcut(event, "snapToGrid")) {
        event.preventDefault()
        current.onToggleSnap?.()
        return
      }
      if (matchesShortcut(event, "play")) {
        event.preventDefault()
        current.onPlay?.()
        return
      }
      if (matchesShortcut(event, "lesson")) {
        event.preventDefault()
        current.onLesson?.()
        return
      }
      if (matchesShortcut(event, "toggleAi")) {
        event.preventDefault()
        current.onToggleAi?.()
        return
      }
      if (event.key.toLowerCase() === TOOL_LOCK_KEY && !event.shiftKey) {
        event.preventDefault()
        current.onToggleLock?.()
        return
      }
      const tool = toolForKey(event)
      if (tool && isToolAvailable(tool)) {
        event.preventDefault()
        current.onTool?.(tool.id)
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [reactFlow])
}
