"use client"

import { useEffect, useRef } from "react"

import type { ReactFlowInstance } from "@xyflow/react"

import {
  isToolAvailable,
  TOOL_LOCK_KEY,
  toolForKey,
  type CanvasToolId,
} from "@/lib/canvas-tools"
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

/** A dialog or menu is open: its keys are its own. */
function isOverlayOpen(): boolean {
  return (
    document.querySelector(
      "[role='dialog'], [role='alertdialog'], [role='menu']",
    ) !== null
  )
}

/**
 * Canvas shortcuts on `window`: `+`/`=` zoom in, `-` zoom out,
 * Cmd/Ctrl+Z undo, Cmd/Ctrl+Shift+Z and Cmd/Ctrl+Y redo, Cmd/Ctrl+D
 * duplicate (instead of the browser's bookmark), Cmd/Ctrl+G group into a
 * zone and Cmd/Ctrl+Shift+G ungroup (instead of the browser's find next /
 * previous), each tool's letter
 * and number, `Q` tool lock and `Escape`. Ignored while typing, so labels
 * keep their own text editing keys; tool keys are also ignored while a
 * dialog or menu is open.
 */
export function useKeyboardShortcuts({
  reactFlow,
  onUndo,
  onRedo,
  onTool,
  onToggleLock,
  onEscape,
  onDuplicate,
  onGroup,
  onUngroup,
}: KeyboardShortcutsOptions) {
  // Latest callbacks, so the listener is attached once.
  const handlers = useRef({
    onUndo,
    onRedo,
    onTool,
    onToggleLock,
    onEscape,
    onDuplicate,
    onGroup,
    onUngroup,
  })
  useEffect(() => {
    handlers.current = {
      onUndo,
      onRedo,
      onTool,
      onToggleLock,
      onEscape,
      onDuplicate,
      onGroup,
      onUngroup,
    }
  })

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || isEditableTarget(event.target)) return
      const {
        onUndo,
        onRedo,
        onTool,
        onToggleLock,
        onEscape,
        onDuplicate,
        onGroup,
        onUngroup,
      } = handlers.current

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
        } else if (key === "d" && !event.shiftKey && !event.repeat && !isOverlayOpen()) {
          event.preventDefault()
          onDuplicate?.()
        } else if (key === "g" && !event.repeat && !isOverlayOpen()) {
          event.preventDefault()
          if (event.shiftKey) onUngroup?.()
          else onGroup?.()
        }
        return
      }

      // Plain keys only: Ctrl/Cmd with +/- stays the browser's page zoom.
      if (event.altKey) return
      if (key === "+" || key === "=") {
        event.preventDefault()
        void reactFlow.zoomIn(ZOOM_ANIMATION)
        return
      }
      if (key === "-") {
        event.preventDefault()
        void reactFlow.zoomOut(ZOOM_ANIMATION)
        return
      }

      if (event.repeat || isOverlayOpen()) return
      if (key === "escape") {
        onEscape?.()
        return
      }
      if (key === TOOL_LOCK_KEY && !event.shiftKey) {
        event.preventDefault()
        onToggleLock?.()
        return
      }
      const tool = toolForKey(event)
      if (tool && isToolAvailable(tool)) {
        event.preventDefault()
        onTool?.(tool.id)
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [reactFlow])
}
