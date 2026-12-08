"use client"

import { useEffect, useRef } from "react"

import type { OnEdgesChange, OnNodesChange, ReactFlowInstance } from "@xyflow/react"

import type { CanvasBatch } from "@/hooks/use-selection-actions"
import { isEditableTarget, isOverlayOpen } from "@/hooks/useKeyboardShortcuts"
import { copySelection, pastedItems, readClipboard } from "@/lib/canvas-clipboard"
import type { CanvasEdge, CanvasNode } from "@/types/canvas"

interface CanvasClipboardOptions {
  reactFlow: ReactFlowInstance<CanvasNode, CanvasEdge>
  onNodesChange: OnNodesChange<CanvasNode>
  onEdgesChange: OnEdgesChange<CanvasEdge>
  batch: CanvasBatch
  /** Off while the canvas is read-only (play mode, spec 47). */
  enabled?: boolean
}

/** Whether the page has selected text, which the browser should copy instead. */
function hasTextSelection(): boolean {
  const selection = window.getSelection()
  return selection !== null && !selection.isCollapsed && selection.toString() !== ""
}

/**
 * Ctrl/Cmd+C and Ctrl/Cmd+V on the canvas (spec 43), through the browser's
 * `copy` and `paste` events (no clipboard permission needed): copying writes
 * the selected nodes and the edges between them; pasting adds fresh copies,
 * selected, a little further down and right each time, as one undo step.
 * Text fields, selected text, dialogs and menus keep the browser's behavior.
 */
export function useCanvasClipboard({
  reactFlow,
  onNodesChange,
  onEdgesChange,
  batch,
  enabled = true,
}: CanvasClipboardOptions) {
  const latest = useRef({ onNodesChange, onEdgesChange, batch, enabled })
  useEffect(() => {
    latest.current = { onNodesChange, onEdgesChange, batch, enabled }
  })
  // How many times the current clipboard text was pasted here.
  const pastes = useRef({ text: "", count: 0 })

  useEffect(() => {
    function isCanvasEvent(event: ClipboardEvent): boolean {
      return latest.current.enabled && !event.defaultPrevented && !isEditableTarget(event.target) && !isOverlayOpen()
    }

    function handleCopy(event: ClipboardEvent) {
      if (!isCanvasEvent(event) || hasTextSelection() || !event.clipboardData) return
      const text = copySelection(reactFlow.getNodes(), reactFlow.getEdges())
      if (!text) return
      event.preventDefault()
      event.clipboardData.setData("text/plain", text)
      pastes.current = { text, count: 0 }
    }

    function handlePaste(event: ClipboardEvent) {
      if (!isCanvasEvent(event) || !event.clipboardData) return
      const text = event.clipboardData.getData("text/plain")
      const snapshot = readClipboard(text)
      if (!snapshot) return
      event.preventDefault()
      const count = pastes.current.text === text ? pastes.current.count + 1 : 1
      pastes.current = { text, count }
      const copies = pastedItems(snapshot, count)
      const { onNodesChange, onEdgesChange, batch } = latest.current
      batch(() => {
        onNodesChange([
          ...reactFlow
            .getNodes()
            .filter((node) => node.selected)
            .map((node) => ({ type: "select" as const, id: node.id, selected: false })),
          ...copies.nodes.map((item) => ({ type: "add" as const, item })),
        ])
        onEdgesChange([
          ...reactFlow
            .getEdges()
            .filter((edge) => edge.selected)
            .map((edge) => ({ type: "select" as const, id: edge.id, selected: false })),
          ...copies.edges.map((item) => ({ type: "add" as const, item })),
        ])
      })
    }

    document.addEventListener("copy", handleCopy)
    document.addEventListener("paste", handlePaste)
    return () => {
      document.removeEventListener("copy", handleCopy)
      document.removeEventListener("paste", handlePaste)
    }
  }, [reactFlow])
}
