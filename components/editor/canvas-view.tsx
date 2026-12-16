"use client"

import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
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
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useKeyPress,
  useReactFlow,
  ViewportPortal,
  type Connection,
  type DefaultEdgeOptions,
  type EdgeTypes,
  type NodeChange,
  type NodeTypes,
  type OnBeforeDelete,
  type OnDelete,
  type OnEdgesChange,
  type OnNodesChange,
  type XYPosition,
} from "@xyflow/react"
import "@xyflow/react/dist/style.css"

import {
  CanvasEdgeView,
  EDGE_END_HANDLE_RADIUS,
  EDGE_COLOR,
  EDGE_STROKE_WIDTH,
} from "@/components/editor/canvas-edge"
import { EdgeLabelPlacementProvider } from "@/components/editor/edge-label-placement"
import { EdgeMarkerDefs } from "@/components/editor/edge-markers"
import { useAiActivity } from "@/components/editor/ai-activity"
import { AlignmentGuides } from "@/components/editor/alignment-guides"
import { EmptyCanvasHint } from "@/components/editor/empty-canvas-hint"
import { useWorkspaceCommands } from "@/components/editor/workspace-commands"
import { CanvasControls } from "@/components/editor/canvas-controls"
import { CanvasDraftOverlay } from "@/components/editor/canvas-draft-overlay"
import { CanvasNodeView } from "@/components/editor/canvas-node"
import { CanvasNoteView } from "@/components/editor/canvas-note"
import { CanvasTextView } from "@/components/editor/canvas-text"
import { CanvasZoneView } from "@/components/editor/canvas-zone"
import {
  ZoneDeleteDialog,
  type ZoneDeleteChoice,
  type ZoneDeleteRequest,
} from "@/components/editor/zone-delete-dialog"
import { CanvasToolbar } from "@/components/editor/canvas-toolbar"
import { ComponentLibraryPanel } from "@/components/editor/component-library-panel"
import { PropertiesPanel } from "@/components/editor/properties-panel"
import { ShortcutsHelpButton } from "@/components/editor/shortcuts-dialog"
import { useAlignmentGuides } from "@/hooks/use-alignment-guides"
import { NewEdgesContext, useCanvasArrivals } from "@/hooks/use-canvas-arrivals"
import { useCanvasClipboard } from "@/hooks/use-canvas-clipboard"
import { useCanvasPointerTools } from "@/hooks/use-canvas-pointer-tools"
import { useCanvasPreferences } from "@/hooks/use-canvas-preferences"
import { useCanvasSelection } from "@/hooks/use-canvas-selection"
import { useCanvasTool } from "@/hooks/use-canvas-tool"
import { useConnectorStyle } from "@/hooks/use-connector-style"
import {
  playHighlightOf,
  PlayHighlightContext,
  usePlayModeContext,
  type PlayHighlight,
} from "@/hooks/use-play-mode"
import {
  useSelectionActions,
  type CanvasBatch,
} from "@/hooks/use-selection-actions"
import {
  useKeyboardShortcuts,
  ZOOM_ANIMATION,
} from "@/hooks/useKeyboardShortcuts"
import { useTheme } from "@/hooks/use-theme"
import {
  COMPONENT_DRAG_MIME,
  createComponentNode,
  parseComponentPlacement,
  type ComponentPlacement,
} from "@/lib/component-library"
import { findFreePosition } from "@/lib/canvas-layout"
import {
  createNoteNode,
  createZoneNode,
  isComponentNode,
  isNoteNode,
  isTextNode,
  isZoneNode,
  ZONE_DRAG_MIME,
} from "@/lib/canvas-nodes"
import {
  adoptionOf,
  itemsLeftInside,
  normalizeHierarchy,
  planZoneDeletion,
  readHierarchy,
  sizeOf,
  withPlacement,
} from "@/lib/canvas-zones"
import { noteColors } from "@/lib/note-tones"
import { getConnectorStyle } from "@/lib/connector-defaults"
import { edgeRoutingOf } from "@/lib/edge-style"
import { dropAnchor } from "@/lib/edge-geometry"
import { setCanvasPreference, type CanvasGrid } from "@/lib/canvas-preferences"
import { renderCanvasImage, type CanvasExportOptions } from "@/lib/canvas-export"
import type { FlowCaptureSource } from "@/lib/flow-video-capture"
import type { VideoBox } from "@/lib/flow-video"
import { isTextTool, shapeOfTool, type ActiveCanvasTool } from "@/lib/canvas-tools"
import { isNodeLocked } from "@/lib/node-appearance"
import { nodeColorOf, nodePalette } from "@/lib/node-colors"
import { cn } from "@/lib/utils"
import {
  createCanvasEdge,
  isValidCanvasConnection,
  reconnectedEdge,
} from "@/lib/canvas-edges"
import {
  createShapeNode,
  parseShapeDragPayload,
  SHAPE_DRAG_MIME,
} from "@/lib/canvas-shapes"
import {
  CANVAS_EDGE_TYPE,
  CANVAS_NODE_TYPE,
  CANVAS_NOTE_TYPE,
  CANVAS_TEXT_TYPE,
  CANVAS_ZONE_TYPE,
  type CanvasEdge,
  type CanvasNode,
} from "@/types/canvas"

const nodeTypes: NodeTypes = {
  [CANVAS_NODE_TYPE]: CanvasNodeView,
  [CANVAS_ZONE_TYPE]: CanvasZoneView,
  [CANVAS_NOTE_TYPE]: CanvasNoteView,
  [CANVAS_TEXT_TYPE]: CanvasTextView,
}
const edgeTypes: EdgeTypes = { [CANVAS_EDGE_TYPE]: CanvasEdgeView }

// Applied to every edge at render time, including edges created before edges
// had a type: canvas edge, light thin stroke with rounded ends. Arrowheads
// are drawn by the edge itself from its data (`EdgeMarkerDefs`).
const DEFAULT_EDGE_OPTIONS: DefaultEdgeOptions = {
  type: CANVAS_EDGE_TYPE,
  style: {
    stroke: EDGE_COLOR,
    strokeWidth: EDGE_STROKE_WIDTH,
    strokeLinecap: "round",
    strokeLinejoin: "round",
  },
}

/** The line drawn while connecting follows the routing new edges get. */
const CONNECTION_LINE_TYPES = {
  elbow: ConnectionLineType.SmoothStep,
  curved: ConnectionLineType.Bezier,
  straight: ConnectionLineType.Straight,
} as const
const CONNECTION_LINE_STYLE = {
  stroke: EDGE_COLOR,
  strokeWidth: EDGE_STROKE_WIDTH,
  strokeLinecap: "round" as const,
}
const DELETE_KEYS = ["Backspace", "Delete"]

/** The background grid gap; snap to grid uses the same step. */
const GRID_GAP = 24
const SNAP_GRID: [number, number] = [GRID_GAP, GRID_GAP]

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

/**
 * The background grid per preference: a subtle dot grid (default) or fine
 * lines, in the theme's grid tokens, or none. The canvas itself sits on the
 * page color (mist in light, graphite in dark).
 */
function CanvasGridBackground({ grid }: { grid: CanvasGrid }) {
  if (grid === "none") return null
  if (grid === "lines") {
    return (
      <Background
        variant={BackgroundVariant.Lines}
        gap={GRID_GAP}
        lineWidth={1}
        color="var(--canvas-grid-line)"
      />
    )
  }
  return (
    <Background
      variant={BackgroundVariant.Dots}
      gap={GRID_GAP}
      size={1.5}
      color="var(--canvas-grid)"
    />
  )
}

/**
 * Minimap colors, per theme: components in their palette fill and stroke,
 * zones as a faint tint with their stroke, notes in their tone, free text
 * as a faint mark.
 */
function miniMapFill(node: CanvasNode): string {
  if (isNoteNode(node)) return noteColors(node.data.tone).fill
  if (isTextNode(node)) return "color-mix(in srgb, var(--text-primary) 15%, transparent)"
  const palette = nodePalette(nodeColorOf(node.data.color))
  return isZoneNode(node) ? `color-mix(in srgb, ${palette.stroke} 8%, transparent)` : palette.fill
}

function miniMapStroke(node: CanvasNode): string {
  if (isNoteNode(node)) return noteColors(node.data.tone).stroke
  if (isTextNode(node)) return "transparent"
  return nodePalette(nodeColorOf(node.data.color)).stroke
}

/**
 * Play mode (spec 47): read-only. Any drag pans, wheel and pinch zoom;
 * nothing can be selected, moved, connected or deleted.
 */
const PLAY_INTERACTION = {
  panOnDrag: true,
  selectionOnDrag: false,
  nodesDraggable: false,
  nodesConnectable: false,
  elementsSelectable: false,
  edgesReconnectable: false,
  nodesFocusable: false,
  edgesFocusable: false,
}

/** Middle mouse button: pans with the select tool (Space + drag too). */
const PAN_BUTTONS_SELECT = [1]

/**
 * How React Flow behaves under each tool. Select: drag selects, nodes move.
 * Hand: any drag pans and nothing is selected. Drawing tools (shapes,
 * connector): the press goes to `useCanvasPointerTools`, nodes stay put.
 * Space + drag pans with every tool (React Flow's pan key).
 */
function interactionFor(tool: ActiveCanvasTool) {
  if (tool === "select") {
    return {
      panOnDrag: PAN_BUTTONS_SELECT,
      selectionOnDrag: true,
      nodesDraggable: true,
      nodesConnectable: true,
      elementsSelectable: true,
      // Ends of the selected connection can be dragged (spec 39a).
      edgesReconnectable: true,
    }
  }
  return {
    panOnDrag: tool === "hand" ? true : PAN_BUTTONS_SELECT,
    selectionOnDrag: false,
    nodesDraggable: false,
    nodesConnectable: false,
    elementsSelectable: false,
    edgesReconnectable: false,
  }
}

/** Cursor per tool, over the pane and the nodes. */
function cursorFor(tool: ActiveCanvasTool): string | undefined {
  if (tool === "hand") return "[&_.react-flow__node]:cursor-grab"
  if (isTextTool(tool)) {
    return "[&_.react-flow__node]:cursor-text [&_.react-flow__pane]:cursor-text"
  }
  if (tool === "connector" || shapeOfTool(tool)) {
    return "[&_.react-flow__node]:cursor-crosshair [&_.react-flow__pane]:cursor-crosshair"
  }
  return undefined
}

/** Zones are drawn below every other node: their stacking starts here. */
const ZONE_Z_INDEX = -1000

/**
 * The stored nodes as React Flow draws them. Parents come first and every
 * parent link is valid (spec 40, `normalizeHierarchy`). Locked nodes (spec
 * 39) get React Flow's per-node `draggable: false` (no drag, also as part of
 * a selection or with the arrow keys) and `deletable: false` (Delete and the
 * panel skip them); they stay selectable, so they can be unlocked. Zones get
 * a `style`: a negative z-index (below edges and nodes, nested zones above
 * their parent), and no pointer events on their empty inside, so a press
 * there reaches the canvas (their tag and border take them back). These
 * Nodes the AI just added get the `ai-arrival` class (spec 43). These
 * flags are derived here, never stored: `withoutRenderFlags` takes them off
 * the nodes React Flow hands back.
 */
function forRendering(
  nodes: readonly CanvasNode[],
  aiArrivals: ReadonlySet<string>,
  play: PlayHighlight | null,
): CanvasNode[] {
  const { depths } = readHierarchy(nodes)
  return normalizeHierarchy(nodes).map((stored) => {
    const className = play
      ? playClassOf(play, stored.id)
      : aiArrivals.has(stored.id)
        ? "ai-arrival"
        : undefined
    const node = className ? { ...stored, className } : stored
    if (isZoneNode(node)) {
      const zIndex = ZONE_Z_INDEX + (depths.get(node.id) ?? 0)
      return { ...node, style: { zIndex, pointerEvents: "none" as const } }
    }
    return isNodeLocked(node.data) ? { ...node, draggable: false, deletable: false } : node
  })
}

/**
 * During play (specs 47 and 47a): only what the step has reached is shown;
 * what appears at this step animates in (`play-fresh`, or
 * `play-fresh-again` after "Replay this step", so the animation restarts).
 * On a request path the current step's two components are lit and those
 * reached earlier half-lit.
 */
function playClassOf(play: PlayHighlight, id: string): string | undefined {
  if (!play.shown.has(id)) return "play-hidden"
  const classes: string[] = []
  if (play.fresh.has(id)) classes.push(play.replay % 2 === 0 ? "play-fresh" : "play-fresh-again")
  if (play.kind === "path") {
    classes.push(play.lit.has(id) ? "play-lit" : play.visited.has(id) ? "play-visited" : "")
  }
  return classes.filter(Boolean).join(" ") || undefined
}

const RENDER_FLAGS = ["draggable", "deletable", "style", "className"] as const

function withoutRenderFlags(change: NodeChange<CanvasNode>): NodeChange<CanvasNode> {
  if (change.type !== "add" && change.type !== "replace") return change
  if (!RENDER_FLAGS.some((flag) => flag in change.item)) return change
  const item = { ...change.item }
  for (const flag of RENDER_FLAGS) delete item[flag]
  return { ...change, item }
}

/** Without a room, writes simply run one after the other. */
const runNow: CanvasBatch = (write) => write()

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
  /** Places a catalog component at the center of the view, selected. */
  placeComponent: (placement: ComponentPlacement) => void
  /** Places an empty zone at the center of the view, selected. */
  placeZone: () => void
  /** Places an empty note at the center of the view, ready to write in. */
  placeNote: () => void
  /** The whole canvas as an image (data URL); null when it is empty. */
  exportImage: (options: CanvasExportOptions) => Promise<string | null>
  /**
   * What the animated export reads from the rendered canvas (spec 47): the
   * viewport, each component's box and each connection's path.
   */
  captureFlowSource: () => FlowCaptureSource | null
}

export interface CanvasViewProps {
  ref?: Ref<CanvasViewHandle>
  nodes: CanvasNode[]
  edges: CanvasEdge[]
  onNodesChange: OnNodesChange<CanvasNode>
  onEdgesChange: OnEdgesChange<CanvasEdge>
  onDelete: OnDelete<CanvasNode, CanvasEdge>
  /**
   * Groups writes to nodes and edges into one change (one undo step): the
   * room's `batch`. Defaults to running them as they come.
   */
  batch?: CanvasBatch
  history: CanvasHistory
  /**
   * The local pointer over the canvas, in flow coordinates; null once it
   * leaves. Used to broadcast the cursor to other participants.
   */
  onCursorMove?: (position: XYPosition | null) => void
  /** Shows the "how to start" hint (an empty canvas, once loaded). */
  showEmptyHint?: boolean
  /** Overlays rendered over the canvas, inside the React Flow provider. */
  children?: ReactNode
}

/** Drag types the canvas accepts: tool-bar shapes, library components and zones. */
const DROP_TYPES = [SHAPE_DRAG_MIME, COMPONENT_DRAG_MIME, ZONE_DRAG_MIME]

/**
 * The canvas surface: React Flow, the tool bar, zoom controls, the library
 * and properties panels, shape and component creation (click, drag-to-size, drag-and-drop)
 * and the connector. It renders whatever nodes and edges it is given; the caller owns
 * the state.
 */
export function CanvasView(props: CanvasViewProps) {
  return (
    <ReactFlowProvider>
      <EdgeLabelPlacementProvider>
        <CanvasSurface {...props} />
      </EdgeLabelPlacementProvider>
    </ReactFlowProvider>
  )
}

function CanvasSurface({
  ref,
  nodes: storedNodes,
  edges,
  onNodesChange: onStoredNodesChange,
  onEdgesChange,
  onDelete,
  batch = runNow,
  history,
  onCursorMove,
  showEmptyHint = false,
  children,
}: CanvasViewProps) {
  const { isGenerating } = useAiActivity()
  const arrivals = useCanvasArrivals(storedNodes, edges, isGenerating)
  const play = usePlayModeContext()
  const isPlaying = Boolean(play?.session)
  const playHighlight = useMemo(
    () => playHighlightOf(play),
    // Only what is lit matters here, not the clock or the controls.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [play?.session, play?.flow, play?.lesson, play?.step, play?.stepIndex, play?.replayCount],
  )
  const nodes = useMemo(
    () => forRendering(storedNodes, arrivals.aiNodeIds, playHighlight),
    [storedNodes, arrivals.aiNodeIds, playHighlight],
  )
  const reactFlow = useReactFlow<CanvasNode, CanvasEdge>()
  const guides = useAlignmentGuides(reactFlow)
  const { adjust: alignDrag } = guides
  // Every node change goes through here: alignment guides snap a dragged
  // node first, then render-only flags are taken off before storing.
  const onNodesChange = useCallback(
    (changes: NodeChange<CanvasNode>[]) =>
      onStoredNodesChange(alignDrag(changes).map(withoutRenderFlags)),
    [onStoredNodesChange, alignDrag],
  )
  const surfaceRef = useRef<HTMLDivElement>(null)
  const { resolved: resolvedTheme } = useTheme()
  const { grid, snap } = useCanvasPreferences()
  const commands = useWorkspaceCommands()
  const connectorStyle = useConnectorStyle()
  const { screenToFlowPosition } = reactFlow
  const tools = useCanvasTool()
  const isPanKeyPressed = useKeyPress("Space")
  const [zoneDelete, setZoneDelete] = useState<ZoneDeleteRequest | null>(null)

  /**
   * A new node, put in the zone under its center (spec 40): its position
   * becomes relative to that zone. Nodes are created at canvas coordinates.
   */
  const placeInZone = useCallback(
    <T extends CanvasNode>(node: T): T => {
      const hierarchy = readHierarchy([...reactFlow.getNodes(), node])
      const placement = adoptionOf(hierarchy, node.id)
      return placement ? withPlacement(node, placement) : node
    },
    [reactFlow],
  )

  const pointerTools = useCanvasPointerTools({
    tool: tools.tool,
    reactFlow,
    onNodesChange,
    onEdgesChange,
    isPanKeyPressed,
    onPlaced: tools.finishPlacing,
    placeInZone,
  })

  const selection = useCanvasSelection()
  const selectionActions = useSelectionActions({
    reactFlow,
    onNodesChange,
    onEdgesChange,
    onDelete,
    batch,
  })

  useCanvasClipboard({ reactFlow, onNodesChange, onEdgesChange, batch, enabled: !isPlaying })

  // Play mode starts with the select tool and the library closed, so
  // nothing is left half-placed behind the read-only canvas.
  const { selectTool, closeLibrary } = tools
  useEffect(() => {
    if (!isPlaying) return
    selectTool("select")
    closeLibrary()
  }, [isPlaying, selectTool, closeLibrary])

  function fitView() {
    void reactFlow.fitView({ ...FIT_VIEW_OPTIONS, ...ZOOM_ANIMATION })
  }

  /**
   * The canvas as an image. While it renders, the surface is marked
   * `data-exporting`, which drops hover halos and transitions, so the image
   * shows the diagram, not the pointer.
   */
  async function exportImage(options: CanvasExportOptions) {
    const surface = surfaceRef.current
    const viewport = surface?.querySelector<HTMLElement>(".react-flow__viewport")
    const all = reactFlow.getNodes()
    if (!surface || !viewport || all.length === 0) return null
    surface.setAttribute("data-exporting", "")
    try {
      await new Promise((resolve) => requestAnimationFrame(resolve))
      return await renderCanvasImage(viewport, reactFlow.getNodesBounds(all), options)
    } finally {
      surface.removeAttribute("data-exporting")
    }
  }

  function captureFlowSource(): FlowCaptureSource | null {
    const surface = surfaceRef.current
    const viewport = surface?.querySelector<HTMLElement>(".react-flow__viewport")
    if (!surface || !viewport) return null
    const boxes = new Map<string, VideoBox>()
    // Every element but zones: components, and the notes and shapes a lesson shows (spec 47c).
    for (const node of reactFlow.getNodes()) {
      if (isZoneNode(node)) continue
      const internal = reactFlow.getInternalNode(node.id)
      if (!internal) continue
      boxes.set(node.id, {
        ...internal.internals.positionAbsolute,
        width: internal.measured.width ?? node.width ?? 0,
        height: internal.measured.height ?? node.height ?? 0,
      })
    }
    const paths = new Map<string, SVGPathElement>()
    surface.querySelectorAll(".react-flow__edge").forEach((edge) => {
      const id = edge.getAttribute("data-id")
      const path = edge.querySelector<SVGPathElement>(".react-flow__edge-path")
      if (id && path) paths.set(id, path)
    })
    // Zones with the elements inside them, at any depth (spec 47b).
    const nodes = reactFlow.getNodes()
    const parentOf = new Map(nodes.map((node) => [node.id, node.parentId]))
    const zones = new Map<string, { box: VideoBox; members: string[] }>()
    for (const node of nodes) {
      if (!isZoneNode(node)) continue
      const internal = reactFlow.getInternalNode(node.id)
      if (!internal) continue
      zones.set(node.id, {
        box: {
          ...internal.internals.positionAbsolute,
          width: internal.measured.width ?? node.width ?? 0,
          height: internal.measured.height ?? node.height ?? 0,
        },
        members: [],
      })
    }
    for (const id of boxes.keys()) {
      let parent = parentOf.get(id)
      const seen = new Set<string>()
      while (parent && !seen.has(parent)) {
        seen.add(parent)
        zones.get(parent)?.members.push(id)
        parent = parentOf.get(parent)
      }
    }
    return { viewport, boxes, paths, zones }
  }

  useImperativeHandle(ref, () => ({
    fitView,
    placeComponent,
    placeZone,
    placeNote,
    exportImage,
    captureFlowSource,
  }))

  useKeyboardShortcuts({
    reactFlow,
    onUndo: history.undo,
    onRedo: history.redo,
    onTool: tools.selectTool,
    onToggleLock: tools.toggleLock,
    onDuplicate: selectionActions.duplicate,
    onGroup: selectionActions.group,
    onUngroup: selectionActions.ungroup,
    onShowShortcuts: commands?.openShortcuts,
    onToggleAi: commands?.toggleAi,
    onToggleSnap: () => setCanvasPreference("snap", !snap),
    onPlay: commands?.openPlayMenu,
    onLesson: commands?.startLesson,
    enabled: !isPlaying,
    onEscape: () => {
      if (tools.isLibraryOpen) tools.closeLibrary()
      else tools.selectTool("select")
    },
  })

  // Edges are built here rather than by Liveblocks' `onConnect`, so every
  // stored edge carries the `canvasEdge` type; they sync as edge changes.
  // An end of a connection dropped on a node or side (spec 39a): one
  // `replace` change, so Liveblocks syncs it as one undo step. A drop on
  // empty canvas never gets here, so the connection snaps back.
  function handleReconnect(edge: CanvasEdge, connection: Connection) {
    const moved = reconnectedEdge(edge, connection)
    if (moved) onEdgesChange([{ type: "replace", id: edge.id, item: moved }])
  }

  // Where the pointer is while a connection is dragged from a handle, so
  // the drop point can fix the target end (spec 50).
  const connectPointer = useRef<{ x: number; y: number; alt: boolean } | null>(null)
  function handleConnectStart() {
    const follow = (event: PointerEvent) => {
      connectPointer.current = { x: event.clientX, y: event.clientY, alt: event.altKey }
    }
    const stop = () => {
      window.removeEventListener("pointermove", follow)
      window.removeEventListener("pointerup", stop, true)
      // The drop is read in `handleConnect`, which runs during this pointerup.
      setTimeout(() => {
        connectPointer.current = null
      })
    }
    window.addEventListener("pointermove", follow)
    window.addEventListener("pointerup", stop, true)
  }

  // A connection dragged from a handle: both ends automatic (spec 50),
  // except a target dropped on its outline, fixed there.
  function handleConnect(connection: Connection) {
    if (!isValidCanvasConnection(connection)) return
    const source = reactFlow.getNode(connection.source)
    const sourceKind = source && isComponentNode(source) ? source.data.kind : undefined
    const target = reactFlow.getInternalNode(connection.target)
    const pointer = connectPointer.current
    const targetAnchor =
      target && pointer
        ? dropAnchor(
            {
              ...target.internals.positionAbsolute,
              width: target.measured.width ?? 0,
              height: target.measured.height ?? 0,
            },
            screenToFlowPosition({ x: pointer.x, y: pointer.y }),
            pointer.alt,
          )
        : null
    onEdgesChange([
      {
        type: "add",
        item: createCanvasEdge(
          { ...connection, sourceHandle: null, targetHandle: null },
          { style: getConnectorStyle(), sourceKind, ...(targetAnchor && { targetAnchor }) },
        ),
      },
    ])
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    const type = DROP_TYPES.find((type) => event.dataTransfer.types.includes(type))
    if (!type) return
    event.preventDefault()
    event.dataTransfer.dropEffect = type === SHAPE_DRAG_MIME ? "move" : "copy"
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    const center = screenToFlowPosition({
      x: event.clientX,
      y: event.clientY,
    })
    const shape = parseShapeDragPayload(
      event.dataTransfer.getData(SHAPE_DRAG_MIME),
    )
    if (shape) {
      event.preventDefault()
      onNodesChange([{ type: "add", item: placeInZone(createShapeNode(shape, center)) }])
      return
    }
    const component = parseComponentPlacement(
      event.dataTransfer.getData(COMPONENT_DRAG_MIME),
    )
    if (component) {
      event.preventDefault()
      onNodesChange([
        { type: "add", item: placeInZone(createComponentNode(component, center)) },
      ])
      return
    }
    if (event.dataTransfer.types.includes(ZONE_DRAG_MIME)) {
      event.preventDefault()
      onNodesChange([{ type: "add", item: placeInZone(createZoneNode(center)) }])
    }
  }

  /** The center of the visible canvas, in canvas coordinates. */
  function viewCenter() {
    const bounds = surfaceRef.current?.getBoundingClientRect()
    if (!bounds) return null
    return screenToFlowPosition({
      x: bounds.left + bounds.width / 2,
      y: bounds.top + bounds.height / 2,
    })
  }

  /** Adds `node` selected, alone in the selection. */
  function addSelected(node: CanvasNode) {
    const deselect = reactFlow
      .getNodes()
      .filter((other) => other.selected)
      .map((other) => ({ type: "select" as const, id: other.id, selected: false }))
    onNodesChange([...deselect, { type: "add", item: { ...node, selected: true } }])
  }

  /**
   * Places a library component at the center of the view, moved to the
   * nearest free spot if something is already there, and selects it.
   */
  function placeComponent(placement: ComponentPlacement) {
    const center = viewCenter()
    if (!center) return
    const node = createComponentNode(placement, center)
    const size = { width: node.width ?? 0, height: node.height ?? 0 }
    // Other components (and notes) are obstacles; zones are not, as a
    // component may go inside one. Boxes in canvas coordinates.
    const { absolute } = readHierarchy(reactFlow.getNodes())
    const obstacles = reactFlow
      .getNodes()
      .filter((other) => !isZoneNode(other))
      .map((other) => ({ position: absolute.get(other.id) ?? other.position, ...sizeOf(other) }))
    const position = findFreePosition(node.position, size, obstacles)
    addSelected(placeInZone({ ...node, position }))
  }

  /** Places an empty zone at the center of the view (library, spec 40). */
  function placeZone() {
    const center = viewCenter()
    if (center) addSelected(placeInZone(createZoneNode(center)))
  }

  /**
   * Places an empty note at the center of the view (command palette, spec
   * 43); placed selected and empty, it opens for writing like the Note tool.
   */
  function placeNote() {
    const center = viewCenter()
    if (center) addSelected(placeInZone(createNoteNode(center)))
  }

  /**
   * Nodes dropped inside a zone become its children; nodes dragged out of
   * one leave it (spec 40). Only the dragged nodes whose zone is not dragged
   * along are checked, at the position they were dropped.
   */
  function handleNodeDragStop(_event: unknown, _node: CanvasNode, dragged: CanvasNode[]) {
    guides.clear()
    const draggedById = new Map(dragged.map((node) => [node.id, node]))
    const current = reactFlow
      .getNodes()
      .map((node) => {
        const moved = draggedById.get(node.id)
        return moved ? { ...node, position: moved.position } : node
      })
    const hierarchy = readHierarchy(current)
    const changes: NodeChange<CanvasNode>[] = []
    for (const node of dragged) {
      const parent = hierarchy.parents.get(node.id)
      if (parent && draggedById.has(parent)) continue
      const placement = adoptionOf(hierarchy, node.id)
      const live = hierarchy.byId.get(node.id)
      if (!placement || !live) continue
      changes.push({ type: "replace", id: node.id, item: withPlacement(live, placement) })
    }
    if (changes.length > 0) onNodesChange(changes)
  }

  /**
   * Deleting a zone that still holds items asks what to do with them (spec
   * 40): delete the zone only (they stay where they are) or everything
   * inside. Either way the deletion is done here, in one batch (one undo
   * step), and React Flow's own is cancelled. Other deletions go through.
   */
  const handleBeforeDelete: OnBeforeDelete<CanvasNode, CanvasEdge> = async ({
    nodes: doomed,
    edges: doomedEdges,
  }) => {
    const doomedIds = new Set(doomed.map((node) => node.id))
    // What the user deleted: React Flow adds what deleted zones hold.
    const chosen = new Set(
      doomed
        .filter((node) => node.selected || !node.parentId || !doomedIds.has(node.parentId))
        .map((node) => node.id),
    )
    const all = reactFlow.getNodes()
    const items = itemsLeftInside(all, chosen)
    if (items === 0) return true

    const choice = await new Promise<ZoneDeleteChoice | null>((resolve) =>
      setZoneDelete({ items, resolve }),
    )
    setZoneDelete(null)
    if (!choice) return false

    const byId = new Map(all.map((node) => [node.id, node]))
    const { removed, placements } = planZoneDeletion(all, chosen, choice, (id) =>
      isNodeLocked(byId.get(id)?.data),
    )
    const edges = doomedEdges.filter(
      (edge) => edge.selected || removed.has(edge.source) || removed.has(edge.target),
    )
    batch(() => {
      onNodesChange(
        placements.flatMap((placement) => {
          const node = byId.get(placement.id)
          return node
            ? [{ type: "replace" as const, id: node.id, item: withPlacement(node, placement) }]
            : []
        }),
      )
      onDelete({ nodes: all.filter((node) => removed.has(node.id)), edges })
    })
    return false
  }

  function handleMouseMove(event: MouseEvent) {
    onCursorMove?.(
      screenToFlowPosition({ x: event.clientX, y: event.clientY }),
    )
  }

  return (
    <div
      ref={surfaceRef}
      data-playing={isPlaying ? (play?.session?.kind ?? "") : undefined}
      className={cn("relative size-full", !isPlaying && cursorFor(tools.tool))}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      onPointerDown={pointerTools.onPointerDown}
    >
      <PlayHighlightContext value={playHighlight}>
      <NewEdgesContext value={arrivals.edgeIds}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        defaultEdgeOptions={DEFAULT_EDGE_OPTIONS}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnectStart={handleConnectStart}
        onConnect={handleConnect}
        onReconnect={handleReconnect}
        reconnectRadius={EDGE_END_HANDLE_RADIUS}
        isValidConnection={isValidCanvasConnection}
        onDelete={onDelete}
        onBeforeDelete={handleBeforeDelete}
        onNodeDragStop={handleNodeDragStop}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => onCursorMove?.(null)}
        connectionMode={ConnectionMode.Loose}
        connectionLineType={CONNECTION_LINE_TYPES[edgeRoutingOf(connectorStyle)]}
        connectionLineStyle={CONNECTION_LINE_STYLE}
        connectionRadius={32}
        deleteKeyCode={isPlaying ? null : DELETE_KEYS}
        panActivationKeyCode={isPlaying ? null : "Space"}
        snapToGrid={snap}
        snapGrid={SNAP_GRID}
        {...(isPlaying ? PLAY_INTERACTION : interactionFor(tools.tool))}
        fitView
        fitViewOptions={FIT_VIEW_OPTIONS}
        minZoom={MIN_ZOOM}
        maxZoom={MAX_ZOOM}
        colorMode={resolvedTheme}
        className={CANVAS_THEME}
      >
        <CanvasGridBackground grid={grid} />
        {/* Inside the viewport, so an exported image keeps its arrowheads. */}
        <ViewportPortal>
          <EdgeMarkerDefs />
        </ViewportPortal>
        <AlignmentGuides guides={guides.guides} />
        {/* Hidden while playing: it would show what the step has not reached. */}
        {!isPlaying && (
          <MiniMap<CanvasNode>
            nodeColor={miniMapFill}
            nodeStrokeColor={miniMapStroke}
            nodeStrokeWidth={2}
            nodeBorderRadius={4}
            maskColor="color-mix(in srgb, var(--bg-base) 60%, transparent)"
            // Bottom-right, beside the help button; hidden on narrow screens.
            position="bottom-right"
            className="glass island-enter m-0! right-[4.25rem]! bottom-3! overflow-hidden rounded-2xl max-lg:hidden"
          />
        )}
      </ReactFlow>
      </NewEdgesContext>
      </PlayHighlightContext>
      <EmptyCanvasHint
        visible={showEmptyHint}
        onOpenLibrary={() => {
          if (!tools.isLibraryOpen) tools.selectTool("library")
        }}
      />
      <CanvasDraftOverlay draft={pointerTools.draft} />
      {children}
      <CanvasToolbar tools={tools} history={history} hidden={isPlaying} />
      <PropertiesPanel
        selection={selection}
        actions={selectionActions}
        isLibraryOpen={tools.isLibraryOpen}
      />
      <ComponentLibraryPanel
        isOpen={tools.isLibraryOpen}
        onClose={tools.closeLibrary}
        onPlace={placeComponent}
        onPlaceZone={placeZone}
      />
      <ZoneDeleteDialog request={zoneDelete} />
      {commands && !isPlaying && <ShortcutsHelpButton onOpen={commands.openShortcuts} />}
      {/* Play has its own panels at the bottom; wheel and pinch still zoom. */}
      {!isPlaying && (
        <CanvasControls
          onZoomIn={() => void reactFlow.zoomIn(ZOOM_ANIMATION)}
          onZoomOut={() => void reactFlow.zoomOut(ZOOM_ANIMATION)}
          onZoomReset={() => void reactFlow.zoomTo(1, ZOOM_ANIMATION)}
          onFitView={fitView}
          onUndo={history.undo}
          onRedo={history.redo}
          canUndo={history.canUndo}
          canRedo={history.canRedo}
        />
      )}
    </div>
  )
}
