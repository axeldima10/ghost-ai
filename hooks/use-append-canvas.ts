"use client"

import { useRoom } from "@liveblocks/react"

import type { ReplaceableCanvasFlow } from "@/hooks/use-replace-canvas"
import type { CanvasEdge, CanvasNode } from "@/types/canvas"

/** The parts of the Liveblocks flow that adding to the canvas writes through. */
export type AppendableCanvasFlow = Pick<ReplaceableCanvasFlow, "onNodesChange" | "onEdgesChange">

/**
 * Returns a function that adds nodes and edges to the shared canvas next to
 * what is there ("Add to canvas" for a starter template). One `room.batch`:
 * collaborators see a single change and one undo removes it all. Zones must
 * come before their children (`normalizeHierarchy` order).
 */
export function useAppendCanvas(flow: AppendableCanvasFlow) {
  const room = useRoom()

  return function appendCanvas(nodes: CanvasNode[], edges: CanvasEdge[]) {
    room.batch(() => {
      flow.onNodesChange(nodes.map((item) => ({ type: "add", item })))
      flow.onEdgesChange(edges.map((item) => ({ type: "add", item })))
    })
  }
}
