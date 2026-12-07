"use client"

import { useCallback, useRef, useState } from "react"

import type { NodeChange, ReactFlowInstance } from "@xyflow/react"

import { alignToNeighbors, type AlignmentGuide, type GuideBox } from "@/lib/alignment-guides"
import type { CanvasEdge, CanvasNode } from "@/types/canvas"

/** Snap distance on screen, in pixels, whatever the zoom. */
const SCREEN_THRESHOLD = 6

/**
 * Alignment guides for a single dragged node (spec 43). `adjust` runs on the
 * node changes before they are stored: while one node is dragged, it snaps
 * the node onto a neighbor's edge or center when close and records the guide
 * lines to draw. The drop (React Flow's last position change, from its own
 * unsnapped drag state) is snapped the same way, then the guides clear; any
 * other change clears them too. Neighbors are every other
 * node except the dragged node's zones and what it holds.
 */
export function useAlignmentGuides(reactFlow: ReactFlowInstance<CanvasNode, CanvasEdge>) {
  const [guides, setGuides] = useState<AlignmentGuide[]>([])
  // The node being dragged alone, so its drop is snapped like its moves.
  const draggingId = useRef<string | null>(null)

  const adjust = useCallback(
    (changes: NodeChange<CanvasNode>[]): NodeChange<CanvasNode>[] => {
      const moves = changes.filter((change) => change.type === "position")
      const move = moves.length === 1 ? moves[0] : null
      const isDrop =
        move?.type === "position" && !move.dragging && draggingId.current === move.id
      if (!move || move.type !== "position" || !move.position || (!move.dragging && !isDrop)) {
        if (moves.length > 0) {
          draggingId.current = null
          setGuides((current) => (current.length === 0 ? current : []))
        }
        return changes
      }
      draggingId.current = isDrop ? null : move.id
      const dragged = reactFlow.getInternalNode(move.id)
      if (!dragged) return changes
      // The change is relative to the node's zone; guides work on the canvas.
      const offset = {
        x: dragged.internals.positionAbsolute.x - dragged.position.x,
        y: dragged.internals.positionAbsolute.y - dragged.position.y,
      }
      const moving: GuideBox = {
        x: move.position.x + offset.x,
        y: move.position.y + offset.y,
        width: dragged.measured.width ?? dragged.width ?? 0,
        height: dragged.measured.height ?? dragged.height ?? 0,
      }

      const related = new Set([move.id])
      for (let parent = dragged.parentId; parent; ) {
        related.add(parent)
        parent = reactFlow.getInternalNode(parent)?.parentId
      }
      const neighbors: GuideBox[] = []
      for (const node of reactFlow.getNodes()) {
        if (related.has(node.id)) continue
        const internal = reactFlow.getInternalNode(node.id)
        if (!internal) continue
        // Skip what the dragged node holds (its children move with it).
        let ancestor = internal.parentId
        let inside = false
        while (ancestor) {
          if (ancestor === move.id) {
            inside = true
            break
          }
          ancestor = reactFlow.getInternalNode(ancestor)?.parentId
        }
        if (inside) continue
        neighbors.push({
          ...internal.internals.positionAbsolute,
          width: internal.measured.width ?? internal.width ?? 0,
          height: internal.measured.height ?? internal.height ?? 0,
        })
      }

      const threshold = SCREEN_THRESHOLD / reactFlow.getZoom()
      const aligned = alignToNeighbors(moving, neighbors, threshold)
      setGuides(isDrop ? [] : aligned.guides)
      return changes.map((change) =>
        change === move
          ? { ...move, position: { x: aligned.x - offset.x, y: aligned.y - offset.y } }
          : change,
      )
    },
    [reactFlow],
  )

  const clear = useCallback(() => {
    draggingId.current = null
    setGuides([])
  }, [])

  return { guides, adjust, clear }
}
