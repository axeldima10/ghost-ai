"use client"

import { useRoom } from "@liveblocks/react"
import type { useLiveblocksFlow } from "@liveblocks/react-flow"

import type { CanvasEdge, CanvasNode } from "@/types/canvas"

type CanvasFlow = ReturnType<typeof useLiveblocksFlow<CanvasNode, CanvasEdge>>

/** The parts of the Liveblocks flow that replacing the canvas writes through. */
export type ReplaceableCanvasFlow = Pick<
  CanvasFlow,
  "nodes" | "edges" | "onDelete" | "onNodesChange" | "onEdgesChange"
>

/**
 * Returns a function that replaces every node and edge on the shared canvas.
 * One `room.batch`: collaborators see a single change and one undo restores
 * the previous canvas. Liveblocks' flow ignores `remove` changes, so the
 * clear goes through `onDelete`; the new items are added as `add` changes.
 * Use this for any whole-canvas write (starter templates, AI output).
 */
export function useReplaceCanvas(flow: ReplaceableCanvasFlow) {
  const room = useRoom()

  return function replaceCanvas(nodes: CanvasNode[], edges: CanvasEdge[]) {
    room.batch(() => {
      flow.onDelete({ nodes: flow.nodes ?? [], edges: flow.edges ?? [] })
      flow.onNodesChange(nodes.map((item) => ({ type: "add", item })))
      flow.onEdgesChange(edges.map((item) => ({ type: "add", item })))
    })
  }
}
