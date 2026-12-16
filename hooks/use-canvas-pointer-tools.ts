"use client"

import { useEffect, useRef, useState, type PointerEvent } from "react"

import type {
  InternalNode,
  OnEdgesChange,
  OnNodesChange,
  ReactFlowInstance,
  XYPosition,
} from "@xyflow/react"

import {
  createCanvasEdge,
  isValidCanvasConnection,
  type NodeBox,
} from "@/lib/canvas-edges"
import { dropAnchor } from "@/lib/edge-geometry"
import {
  createNoteNode,
  createTextNode,
  isComponentNode,
} from "@/lib/canvas-nodes"
import { isTextTool, shapeOfTool, type ActiveCanvasTool } from "@/lib/canvas-tools"
import { getConnectorStyle } from "@/lib/connector-defaults"
import {
  createShapeNode,
  DEFAULT_SHAPE_SIZES,
  MIN_NODE_SIZE,
} from "@/lib/canvas-shapes"
import type { CanvasEdge, CanvasNode, ComponentNode, NodeShape } from "@/types/canvas"

/** Below this pointer travel (px) a press is a click, not a drag. */
const CLICK_TOLERANCE = 5

export interface ScreenRect {
  x: number
  y: number
  width: number
  height: number
}

/** What is being drawn, in pixels relative to the canvas element. */
export type CanvasDraft =
  | { kind: "shape"; shape: NodeShape; rect: ScreenRect }
  | { kind: "connector"; from: XYPosition; to: XYPosition }

interface PointerToolsOptions {
  tool: ActiveCanvasTool
  reactFlow: ReactFlowInstance<CanvasNode, CanvasEdge>
  onNodesChange: OnNodesChange<CanvasNode>
  onEdgesChange: OnEdgesChange<CanvasEdge>
  /** Space is held: the drag pans the canvas instead. */
  isPanKeyPressed: boolean
  /** A shape or connection was placed (switches back unless locked). */
  onPlaced: () => void
  /** Puts a new node in the zone under it (spec 40). */
  placeInZone: <T extends CanvasNode>(node: T) => T
}

function rectBetween(a: XYPosition, b: XYPosition): ScreenRect {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  }
}

function boxOf(node: InternalNode<ComponentNode>): NodeBox {
  return {
    position: node.internals.positionAbsolute,
    width: node.measured.width ?? node.width,
    height: node.measured.height ?? node.height,
  }
}

/**
 * Stops the click that follows the current press from reaching the page
 * (captured on `window`), then lets clicks through again.
 */
function swallowNextClick() {
  const swallow = (event: MouseEvent) => event.stopPropagation()
  window.addEventListener("click", swallow, { capture: true })
  window.addEventListener(
    "pointerup",
    () => setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 0),
    { once: true },
  )
}

/**
 * The top-most component under a screen point (zones, notes and free text
 * take no connections). Found by geometry, not the DOM: React Flow turns
 * pointer events off on nodes that can be neither selected nor dragged,
 * which is the case under the drawing tools.
 */
function nodeAt(
  reactFlow: ReactFlowInstance<CanvasNode, CanvasEdge>,
  screen: XYPosition,
): InternalNode<ComponentNode> | null {
  const point = reactFlow.screenToFlowPosition(screen)
  const nodes = reactFlow.getNodes()
  for (let index = nodes.length - 1; index >= 0; index -= 1) {
    if (!isComponentNode(nodes[index])) continue
    // A component's internal node: it carries the component's data.
    const node = reactFlow.getInternalNode(nodes[index].id) as
      | InternalNode<ComponentNode>
      | undefined
    if (!node) continue
    const { position, width = 0, height = 0 } = boxOf(node)
    if (
      point.x >= position.x &&
      point.x <= position.x + width &&
      point.y >= position.y &&
      point.y <= position.y + height
    ) {
      return node
    }
  }
  return null
}

/**
 * Pointer handling for the drawing tools, attached to the canvas element:
 * shape tools create a node by click (default size, centered on the click)
 * or by drag (the dragged rectangle); the connector draws an edge from the
 * node under the press to the node under the release (sides facing each
 * other); the Text and Note tools place free text or a note on a click,
 * selected and open for writing (spec 40). New nodes go in the zone under
 * them.
 */
export function useCanvasPointerTools({
  tool,
  reactFlow,
  onNodesChange,
  onEdgesChange,
  isPanKeyPressed,
  onPlaced,
  placeInZone,
}: PointerToolsOptions) {
  const [draft, setDraft] = useState<CanvasDraft | null>(null)
  // Ends the gesture in progress (tool change or unmount).
  const cancelRef = useRef<(() => void) | null>(null)

  useEffect(() => () => cancelRef.current?.(), [tool])

  function track(
    onMove: (event: globalThis.PointerEvent) => void,
    onUp: (event: globalThis.PointerEvent) => void,
  ) {
    function stop() {
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", handleUp)
      window.removeEventListener("pointercancel", stop)
      cancelRef.current = null
      setDraft(null)
    }
    function handleUp(event: globalThis.PointerEvent) {
      stop()
      onUp(event)
    }
    cancelRef.current?.()
    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", handleUp)
    window.addEventListener("pointercancel", stop)
    cancelRef.current = stop
  }

  function startShape(
    event: PointerEvent<HTMLDivElement>,
    shape: NodeShape,
  ) {
    const bounds = event.currentTarget.getBoundingClientRect()
    const toLocal = (x: number, y: number) => ({
      x: x - bounds.left,
      y: y - bounds.top,
    })
    const start = { x: event.clientX, y: event.clientY }

    track(
      (move) => {
        setDraft({
          kind: "shape",
          shape,
          rect: rectBetween(
            toLocal(start.x, start.y),
            toLocal(move.clientX, move.clientY),
          ),
        })
      },
      (up) => {
        const end = { x: up.clientX, y: up.clientY }
        const isClick =
          Math.abs(end.x - start.x) < CLICK_TOLERANCE &&
          Math.abs(end.y - start.y) < CLICK_TOLERANCE
        let node: ComponentNode
        if (isClick) {
          node = createShapeNode(
            { shape, ...DEFAULT_SHAPE_SIZES[shape] },
            reactFlow.screenToFlowPosition(start),
          )
        } else {
          const from = reactFlow.screenToFlowPosition(start)
          const to = reactFlow.screenToFlowPosition(end)
          const width = Math.max(Math.abs(to.x - from.x), MIN_NODE_SIZE.width)
          const height = Math.max(
            Math.abs(to.y - from.y),
            MIN_NODE_SIZE.height,
          )
          const left = Math.min(from.x, to.x)
          const top = Math.min(from.y, to.y)
          node = createShapeNode(
            { shape, width, height },
            { x: left + width / 2, y: top + height / 2 },
          )
        }
        onNodesChange([{ type: "add", item: placeInZone(node) }])
        onPlaced()
      },
    )
  }

  /**
   * Places free text or a note at the press, selected alone. The click that
   * ends this press would reach the canvas, which clears the selection, so
   * it is stopped.
   */
  function placeText(event: PointerEvent<HTMLDivElement>, kind: "text" | "note") {
    swallowNextClick()
    const point = reactFlow.screenToFlowPosition({ x: event.clientX, y: event.clientY })
    const node: CanvasNode = kind === "note" ? createNoteNode(point) : createTextNode(point)
    const deselect = reactFlow
      .getNodes()
      .filter((other) => other.selected)
      .map((other) => ({ type: "select" as const, id: other.id, selected: false }))
    onNodesChange([...deselect, { type: "add", item: { ...placeInZone(node), selected: true } }])
    onPlaced()
  }

  function startConnector(
    event: PointerEvent<HTMLDivElement>,
    source: InternalNode<ComponentNode>,
  ) {
    const sourceId = source.id
    const bounds = event.currentTarget.getBoundingClientRect()
    const box = boxOf(source)
    const center = reactFlow.flowToScreenPosition({
      x: box.position.x + (box.width ?? 0) / 2,
      y: box.position.y + (box.height ?? 0) / 2,
    })
    const from = { x: center.x - bounds.left, y: center.y - bounds.top }

    track(
      (move) => {
        setDraft({
          kind: "connector",
          from,
          to: { x: move.clientX - bounds.left, y: move.clientY - bounds.top },
        })
      },
      (up) => {
        const target = nodeAt(reactFlow, { x: up.clientX, y: up.clientY })
        if (!target) return
        const connection = { source: sourceId, target: target.id }
        if (!isValidCanvasConnection(connection)) return
        // Automatic ends (spec 50), unless dropped on the target's outline.
        const targetBox = boxOf(target)
        const targetAnchor = dropAnchor(
          { ...targetBox.position, width: targetBox.width ?? 0, height: targetBox.height ?? 0 },
          reactFlow.screenToFlowPosition({ x: up.clientX, y: up.clientY }),
          up.altKey,
        )
        onEdgesChange([
          {
            type: "add",
            item: createCanvasEdge(
              { ...connection, sourceHandle: null, targetHandle: null },
              {
                style: getConnectorStyle(),
                sourceKind: source.data.kind,
                ...(targetAnchor && { targetAnchor }),
              },
            ),
          },
        ])
        onPlaced()
      },
    )
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !event.isPrimary || isPanKeyPressed) return
    if (!(event.target instanceof Element)) return

    if (isTextTool(tool)) {
      if (!event.target.closest(".react-flow__pane")) return
      event.preventDefault()
      placeText(event, tool)
      return
    }
    const shape = shapeOfTool(tool)
    if (shape) {
      // On the canvas itself (the pane, or a node, which lets presses through
      // under this tool), not on chrome or edge labels.
      if (!event.target.closest(".react-flow__pane")) return
      event.preventDefault()
      startShape(event, shape)
      return
    }
    if (tool === "connector") {
      if (!event.target.closest(".react-flow")) return
      const source = nodeAt(reactFlow, { x: event.clientX, y: event.clientY })
      if (!source) return
      event.preventDefault()
      startConnector(event, source)
    }
  }

  return { draft, onPointerDown }
}
