"use client"

import type { DragEvent } from "react"

import { useLiveblocksFlow } from "@liveblocks/react-flow"
import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type NodeTypes,
} from "@xyflow/react"
import "@xyflow/react/dist/style.css"

import { CanvasNodeView } from "@/components/editor/canvas-node"
import { ShapePanel } from "@/components/editor/shape-panel"
import {
  createShapeNode,
  parseShapeDragPayload,
  SHAPE_DRAG_MIME,
} from "@/lib/canvas-shapes"
import {
  CANVAS_NODE_TYPE,
  type CanvasEdge,
  type CanvasNode,
} from "@/types/canvas"

const nodeTypes: NodeTypes = { [CANVAS_NODE_TYPE]: CanvasNodeView }

/** The React Flow canvas, with nodes and edges synced through Liveblocks Storage. */
export function CollaborativeCanvas() {
  return (
    <ReactFlowProvider>
      <FlowCanvas />
    </ReactFlowProvider>
  )
}

function FlowCanvas() {
  const { nodes, edges, onNodesChange, onEdgesChange, onConnect, onDelete } =
    useLiveblocksFlow<CanvasNode, CanvasEdge>({
      suspense: true,
      nodes: { initial: [] },
      edges: { initial: [] },
    })
  const { screenToFlowPosition } = useReactFlow<CanvasNode, CanvasEdge>()

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    if (!event.dataTransfer.types.includes(SHAPE_DRAG_MIME)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = "move"
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    const payload = parseShapeDragPayload(
      event.dataTransfer.getData(SHAPE_DRAG_MIME),
    )
    if (!payload) return
    event.preventDefault()

    const center = screenToFlowPosition({
      x: event.clientX,
      y: event.clientY,
    })
    onNodesChange([{ type: "add", item: createShapeNode(payload, center) }])
  }

  return (
    <div
      className="relative size-full"
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onDelete={onDelete}
        connectionMode={ConnectionMode.Loose}
        fitView
        colorMode="dark"
        className="[--xy-background-color:var(--bg-base)]"
      >
        <Background variant={BackgroundVariant.Dots} />
        <MiniMap<CanvasNode> nodeColor={(node) => node.data.color} />
      </ReactFlow>
      <ShapePanel />
    </div>
  )
}
