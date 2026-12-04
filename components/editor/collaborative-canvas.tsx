"use client"

import { useImperativeHandle, useRef, type Ref } from "react"

import {
  useCanRedo,
  useCanUndo,
  useRedo,
  useRoom,
  useUndo,
} from "@liveblocks/react"
import { useLiveblocksFlow } from "@liveblocks/react-flow"

import {
  CanvasView,
  type CanvasViewHandle,
} from "@/components/editor/canvas-view"
import {
  instantiateTemplate,
  type CanvasTemplate,
} from "@/components/editor/starter-templates"
import type { CanvasEdge, CanvasNode } from "@/types/canvas"

/** Imperative controls for the shared canvas, used by the editor chrome. */
export interface CollaborativeCanvasHandle {
  /** Replaces every node and edge on the canvas with the template's. */
  loadTemplate: (template: CanvasTemplate) => void
}

interface CollaborativeCanvasProps {
  ref?: Ref<CollaborativeCanvasHandle>
}

/** The canvas, with nodes and edges synced through Liveblocks Storage. */
export function CollaborativeCanvas({ ref }: CollaborativeCanvasProps) {
  const flow = useLiveblocksFlow<CanvasNode, CanvasEdge>({
    suspense: true,
    nodes: { initial: [] },
    edges: { initial: [] },
  })
  const room = useRoom()
  const undo = useUndo()
  const redo = useRedo()
  const canUndo = useCanUndo()
  const canRedo = useCanRedo()
  const viewRef = useRef<CanvasViewHandle>(null)

  useImperativeHandle(ref, () => ({
    loadTemplate(template) {
      const { nodes, edges } = instantiateTemplate(template)
      // One batch: collaborators see a single replacement and one undo
      // restores the previous canvas. Liveblocks' flow ignores `remove`
      // changes, so the clear goes through `onDelete`.
      room.batch(() => {
        flow.onDelete({ nodes: flow.nodes, edges: flow.edges })
        flow.onNodesChange(nodes.map((item) => ({ type: "add", item })))
        flow.onEdgesChange(edges.map((item) => ({ type: "add", item })))
      })
      viewRef.current?.fitView()
    },
  }))

  return (
    <CanvasView
      ref={viewRef}
      nodes={flow.nodes}
      edges={flow.edges}
      onNodesChange={flow.onNodesChange}
      onEdgesChange={flow.onEdgesChange}
      onDelete={flow.onDelete}
      history={{ undo, redo, canUndo, canRedo }}
    />
  )
}
