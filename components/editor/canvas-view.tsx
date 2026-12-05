"use client"

import {
  useImperativeHandle,
  type DragEvent,
  type MouseEvent,
  type ReactNode,
  type Ref,
} from "react"

import {
  Background,
  BackgroundVariant,
  ConnectionLineType,
  ConnectionMode,
  MarkerType,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Connection,
  type DefaultEdgeOptions,
  type EdgeTypes,
  type NodeTypes,
  type OnDelete,
  type OnEdgesChange,
  type OnNodesChange,
  type XYPosition,
} from "@xyflow/react"
import "@xyflow/react/dist/style.css"

import {
  CanvasEdgeView,
  EDGE_COLOR,
  EDGE_STROKE_WIDTH,
} from "@/components/editor/canvas-edge"
import { CanvasControls } from "@/components/editor/canvas-controls"
import { CanvasNodeView } from "@/components/editor/canvas-node"
import { ShapePanel } from "@/components/editor/shape-panel"
import {
  useKeyboardShortcuts,
  ZOOM_ANIMATION,
} from "@/hooks/useKeyboardShortcuts"
import {
  createCanvasEdge,
  isValidCanvasConnection,
} from "@/lib/canvas-edges"
import {
  createShapeNode,
  parseShapeDragPayload,
  SHAPE_DRAG_MIME,
} from "@/lib/canvas-shapes"
import {
  CANVAS_EDGE_TYPE,
  CANVAS_NODE_TYPE,
  type CanvasEdge,
  type CanvasNode,
} from "@/types/canvas"

const nodeTypes: NodeTypes = { [CANVAS_NODE_TYPE]: CanvasNodeView }
const edgeTypes: EdgeTypes = { [CANVAS_EDGE_TYPE]: CanvasEdgeView }

// Applied to every edge at render time, including edges created before edges
// had a type: canvas edge, light thin stroke with rounded ends, and a closed
// arrow at the target.
const DEFAULT_EDGE_OPTIONS: DefaultEdgeOptions = {
  type: CANVAS_EDGE_TYPE,
  style: {
    stroke: EDGE_COLOR,
    strokeWidth: EDGE_STROKE_WIDTH,
    strokeLinecap: "round",
    strokeLinejoin: "round",
  },
  markerEnd: {
    type: MarkerType.ArrowClosed,
    color: EDGE_COLOR,
    width: 16,
    height: 16,
  },
}
const CONNECTION_LINE_STYLE = {
  stroke: EDGE_COLOR,
  strokeWidth: EDGE_STROKE_WIDTH,
  strokeLinecap: "round" as const,
}
const DELETE_KEYS = ["Backspace", "Delete"]

// Open at no more than natural size, and allow zooming far out, so the canvas
// reads as an open, infinite surface rather than a few oversized cards.
const MIN_ZOOM = 0.1
const MAX_ZOOM = 2
const FIT_VIEW_OPTIONS = { maxZoom: 1, padding: 0.2 }

// React Flow's dark theme paints its own greys (#141414); map them onto the
// palette so the canvas, minimap and attribution sit flush with the page.
const CANVAS_THEME = [
  "[--xy-background-color:var(--bg-base)]",
  "[--xy-minimap-background-color:var(--bg-surface)]",
  "[--xy-attribution-background-color:transparent]",
].join(" ")

/** Undo/redo for the canvas (the room's Liveblocks history). */
export interface CanvasHistory {
  undo: () => void
  redo: () => void
  canUndo: boolean
  canRedo: boolean
}

/** Imperative controls the caller can use on the rendered canvas. */
export interface CanvasViewHandle {
  /** Fits the view to the nodes, once they have rendered. */
  fitView: () => void
}

export interface CanvasViewProps {
  ref?: Ref<CanvasViewHandle>
  nodes: CanvasNode[]
  edges: CanvasEdge[]
  onNodesChange: OnNodesChange<CanvasNode>
  onEdgesChange: OnEdgesChange<CanvasEdge>
  onDelete: OnDelete<CanvasNode, CanvasEdge>
  history: CanvasHistory
  /**
   * The local pointer over the canvas, in flow coordinates; null once it
   * leaves. Used to broadcast the cursor to other participants.
   */
  onCursorMove?: (position: XYPosition | null) => void
  /** Overlays rendered over the canvas, inside the React Flow provider. */
  children?: ReactNode
}

/**
 * The canvas surface: React Flow, the shape panel and shape drops. It renders
 * whatever nodes and edges it is given; the caller owns the state.
 */
export function CanvasView(props: CanvasViewProps) {
  return (
    <ReactFlowProvider>
      <CanvasSurface {...props} />
    </ReactFlowProvider>
  )
}

function CanvasSurface({
  ref,
  nodes,
  edges,
  onNodesChange,
  onEdgesChange,
  onDelete,
  history,
  onCursorMove,
  children,
}: CanvasViewProps) {
  const reactFlow = useReactFlow<CanvasNode, CanvasEdge>()
  const { screenToFlowPosition } = reactFlow

  function fitView() {
    void reactFlow.fitView({ ...FIT_VIEW_OPTIONS, ...ZOOM_ANIMATION })
  }

  useImperativeHandle(ref, () => ({ fitView }))

  useKeyboardShortcuts({
    reactFlow,
    onUndo: history.undo,
    onRedo: history.redo,
  })

  // Edges are built here rather than by Liveblocks' `onConnect`, so every
  // stored edge carries the `canvasEdge` type; they sync as edge changes.
  function handleConnect(connection: Connection) {
    if (!isValidCanvasConnection(connection)) return
    onEdgesChange([{ type: "add", item: createCanvasEdge(connection) }])
  }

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

  function handleMouseMove(event: MouseEvent) {
    onCursorMove?.(
      screenToFlowPosition({ x: event.clientX, y: event.clientY }),
    )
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
        edgeTypes={edgeTypes}
        defaultEdgeOptions={DEFAULT_EDGE_OPTIONS}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={handleConnect}
        isValidConnection={isValidCanvasConnection}
        onDelete={onDelete}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => onCursorMove?.(null)}
        connectionMode={ConnectionMode.Loose}
        connectionLineType={ConnectionLineType.SmoothStep}
        connectionLineStyle={CONNECTION_LINE_STYLE}
        connectionRadius={32}
        deleteKeyCode={DELETE_KEYS}
        fitView
        fitViewOptions={FIT_VIEW_OPTIONS}
        minZoom={MIN_ZOOM}
        maxZoom={MAX_ZOOM}
        colorMode="dark"
        className={CANVAS_THEME}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={24}
          size={1.5}
          color="var(--text-faint)"
        />
        <MiniMap<CanvasNode>
          nodeColor={(node) => node.data.color}
          nodeBorderRadius={4}
          maskColor="color-mix(in srgb, var(--bg-base) 60%, transparent)"
          // Hidden on narrow screens, where it would cover the shape panel.
          className="overflow-hidden rounded-2xl border border-surface-border max-md:hidden"
        />
      </ReactFlow>
      {children}
      <ShapePanel />
      <CanvasControls
        onZoomIn={() => void reactFlow.zoomIn(ZOOM_ANIMATION)}
        onZoomOut={() => void reactFlow.zoomOut(ZOOM_ANIMATION)}
        onFitView={fitView}
        onUndo={history.undo}
        onRedo={history.redo}
        canUndo={history.canUndo}
        canRedo={history.canRedo}
      />
    </div>
  )
}
