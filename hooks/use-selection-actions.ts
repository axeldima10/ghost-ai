"use client"

import { useMemo } from "react"

import type {
  OnDelete,
  OnEdgesChange,
  OnNodesChange,
  ReactFlowInstance,
} from "@xyflow/react"

import { isComponentNode, isNoteNode, isZoneNode } from "@/lib/canvas-nodes"
import { groupIntoZone, ungroupZone, withPlacement } from "@/lib/canvas-zones"
import { rememberConnectorStyle, type ConnectorStyle } from "@/lib/connector-defaults"
import { edgeArrowheadsOf } from "@/lib/edge-style"
import { isNodeLocked } from "@/lib/node-appearance"
import {
  duplicateItems,
  editableNodes,
  edgeDataOf,
  displayBox,
  restackLayers,
  reversedEdge,
  reversedEdgeData,
  withNodeDisplay,
  withNodeLocked,
} from "@/lib/selection-edits"
import type {
  ArrowHead,
  CanvasEdge,
  CanvasEdgeData,
  CanvasFont,
  CanvasNode,
  CanvasNodeData,
  CanvasNoteData,
  CanvasZoneData,
  NodeDisplay,
} from "@/types/canvas"

/** Runs several canvas writes as one change (one undo step). */
export type CanvasBatch = (write: () => void) => void

export interface SelectionActionsOptions {
  reactFlow: ReactFlowInstance<CanvasNode, CanvasEdge>
  onNodesChange: OnNodesChange<CanvasNode>
  onEdgesChange: OnEdgesChange<CanvasEdge>
  /** Deletes nodes and edges from the room (Liveblocks ignores `remove` changes). */
  onDelete: OnDelete<CanvasNode, CanvasEdge>
  /** The room's `batch`, so writes to nodes and edges are one undo step. */
  batch: CanvasBatch
}

export interface SelectionActions {
  /** Changes the data of every selected, unlocked component. */
  updateNodes: (update: (data: CanvasNodeData) => CanvasNodeData) => void
  /** Changes the data of every selected zone (spec 40). */
  updateZones: (update: (data: CanvasZoneData) => CanvasZoneData) => void
  /** Changes the data of every selected note (spec 40). */
  updateNotes: (update: (data: CanvasNoteData) => CanvasNoteData) => void
  /**
   * Wraps the selected nodes in a new zone (Ctrl/Cmd+G) and selects it;
   * false when nothing can be grouped.
   */
  group: () => boolean
  /**
   * Removes the selected zones, keeping what they hold where it is
   * (Ctrl/Cmd+Shift+G); false when no zone is selected.
   */
  ungroup: () => boolean
  /** Changes the data of every selected edge. */
  updateEdges: (update: (data: CanvasEdgeData) => CanvasEdgeData) => void
  /**
   * Sets routing, stroke or arrowheads on the selected edges and remembers
   * the choice for the next edges (spec 38, connector defaults).
   */
  setEdgeStyle: (style: Pick<ConnectorStyle, "routing" | "stroke">) => void
  /**
   * Sets one end's arrowhead on the selected edges (each keeps its other
   * end) and remembers the resulting pair for the next edges.
   */
  setEdgeArrowhead: (end: "start" | "end", head: ArrowHead) => void
  /** Swaps source and target of the selected edges. */
  reverseEdges: () => void
  /**
   * Sets the font of every selected item with text (spec 50): unlocked
   * components, zones, notes, free text and connections.
   */
  setFont: (font: CanvasFont) => void
  /**
   * Shows the selected, unlocked components as their shape or as an icon
   * (37a), resizing each one around its center; plain shapes stay.
   */
  setDisplay: (display: NodeDisplay) => void
  /** Brings the selected, unlocked nodes above or below all others. */
  restack: (direction: "front" | "back") => void
  /** Locks or unlocks every selected component. */
  setLocked: (locked: boolean) => void
  /** Duplicates the selected nodes (and the edges between them); false if none. */
  duplicate: () => boolean
  /** Deletes the selection; locked nodes stay. */
  deleteSelection: () => void
}

/**
 * What the properties panel and the shortcuts do to the selection (spec 39).
 * Data goes through React Flow's `updateNodeData` / `updateEdgeData` (and
 * `updateNode` / `updateEdge` for layers and direction), which Liveblocks
 * syncs: React Flow queues every update made in one event and hands them to
 * `onNodesChange` (or `onEdgesChange`) in one call, which Liveblocks applies
 * as one batch, so a change to many items is one undo step. Writes touching
 * nodes and edges together (duplicate) run inside `batch`. No server calls.
 * The selection is read when the action runs, never from a stale render.
 */
export function useSelectionActions({
  reactFlow,
  onNodesChange,
  onEdgesChange,
  onDelete,
  batch,
}: SelectionActionsOptions): SelectionActions {
  return useMemo(() => {
    const selectedNodes = () => reactFlow.getNodes().filter((node) => node.selected)
    const selectedEdges = () => reactFlow.getEdges().filter((edge) => edge.selected)

    function updateEdges(update: (data: CanvasEdgeData) => CanvasEdgeData) {
      for (const edge of selectedEdges()) {
        reactFlow.updateEdgeData(edge.id, update(edgeDataOf(edge)), { replace: true })
      }
    }

    return {
      updateNodes(update) {
        for (const node of editableNodes(selectedNodes()).filter(isComponentNode)) {
          reactFlow.updateNodeData(node.id, update(node.data), { replace: true })
        }
      },
      updateZones(update) {
        for (const node of selectedNodes().filter(isZoneNode)) {
          reactFlow.updateNodeData(node.id, update(node.data), { replace: true })
        }
      },
      updateNotes(update) {
        for (const node of selectedNodes().filter(isNoteNode)) {
          reactFlow.updateNodeData(node.id, update(node.data), { replace: true })
        }
      },
      group() {
        const nodes = reactFlow.getNodes()
        const chosen = new Set(nodes.filter((node) => node.selected).map((node) => node.id))
        const grouped = groupIntoZone(nodes, chosen)
        if (!grouped) return false
        const byId = new Map(nodes.map((node) => [node.id, node]))
        onNodesChange([
          ...[...chosen].map((id) => ({ type: "select" as const, id, selected: false })),
          { type: "add", item: { ...grouped.zone, selected: true } },
          ...grouped.placements.flatMap((placement) => {
            const node = byId.get(placement.id)
            if (!node) return []
            const item = withPlacement({ ...node, selected: false }, placement)
            return [{ type: "replace" as const, id: node.id, item }]
          }),
        ])
        return true
      },
      ungroup() {
        const zones = selectedNodes().filter(isZoneNode)
        if (zones.length === 0) return false
        // One zone at a time, each on the result of the previous one, so
        // nested zones ungrouped together land at the right place.
        let nodes: CanvasNode[] = reactFlow.getNodes()
        const moved = new Set<string>()
        for (const zone of zones) {
          const placements = new Map(ungroupZone(nodes, zone.id).map((p) => [p.id, p]))
          nodes = nodes.flatMap((node) => {
            if (node.id === zone.id) return []
            const placement = placements.get(node.id)
            if (!placement) return [node]
            moved.add(node.id)
            return [withPlacement(node, placement)]
          })
        }
        batch(() => {
          onNodesChange(
            nodes
              .filter((node) => moved.has(node.id))
              .map((item) => ({ type: "replace" as const, id: item.id, item })),
          )
          onDelete({ nodes: zones, edges: [] })
        })
        return true
      },
      updateEdges,
      setEdgeStyle(style) {
        updateEdges((data) => ({ ...data, ...style }))
        rememberConnectorStyle(style)
      },
      setEdgeArrowhead(end, head) {
        const edges = selectedEdges()
        if (edges.length === 0) return
        updateEdges((data) => ({
          ...data,
          arrowheads: { ...edgeArrowheadsOf(data), [end]: head },
        }))
        rememberConnectorStyle({
          arrowheads: { ...edgeArrowheadsOf(edgeDataOf(edges[0])), [end]: head },
        })
      },
      setFont(font) {
        for (const node of editableNodes(selectedNodes())) {
          if (node.data.font === font) continue
          reactFlow.updateNodeData(node.id, { ...node.data, font }, { replace: true })
        }
        updateEdges((data) => (data.font === font ? data : { ...data, font }))
      },
      reverseEdges() {
        for (const edge of selectedEdges()) {
          reactFlow.updateEdge(edge.id, { ...reversedEdge(edge), data: reversedEdgeData(edgeDataOf(edge)) })
        }
      },
      setDisplay(display) {
        for (const node of editableNodes(selectedNodes()).filter(isComponentNode)) {
          const data = withNodeDisplay(node.data, display)
          if ((data.display ?? "shape") === (node.data.display ?? "shape")) continue
          reactFlow.updateNode(node.id, { ...displayBox(node, display), data })
        }
      },
      restack(direction) {
        const chosen = new Set(editableNodes(selectedNodes()).map((node) => node.id))
        if (chosen.size === 0) return
        const layers = restackLayers(reactFlow.getNodes(), chosen, direction)
        for (const [id, zIndex] of layers) reactFlow.updateNode(id, { zIndex })
      },
      setLocked(locked) {
        for (const node of selectedNodes().filter(isComponentNode)) {
          if (isNodeLocked(node.data) === locked) continue
          reactFlow.updateNodeData(node.id, withNodeLocked(node.data, locked), {
            replace: true,
          })
        }
      },
      duplicate() {
        const originals = selectedNodes()
        if (originals.length === 0) return false
        const copies = duplicateItems(originals, reactFlow.getEdges())
        batch(() => {
          onNodesChange([
            ...originals.map((node) => ({
              type: "select" as const,
              id: node.id,
              selected: false,
            })),
            ...copies.nodes.map((item) => ({ type: "add" as const, item })),
          ])
          onEdgesChange([
            ...selectedEdges().map((edge) => ({
              type: "select" as const,
              id: edge.id,
              selected: false,
            })),
            ...copies.edges.map((item) => ({ type: "add" as const, item })),
          ])
        })
        return true
      },
      deleteSelection() {
        void reactFlow.deleteElements({
          nodes: selectedNodes(),
          edges: selectedEdges(),
        })
      },
    } satisfies SelectionActions
  }, [reactFlow, onNodesChange, onEdgesChange, onDelete, batch])
}
