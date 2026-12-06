"use client"

import { useStore, type ReactFlowState } from "@xyflow/react"

import type { CanvasEdge, CanvasNode } from "@/types/canvas"

export interface CanvasSelection {
  nodes: CanvasNode[]
  edges: CanvasEdge[]
}

function sameItems<T>(a: readonly T[], b: readonly T[]): boolean {
  return a.length === b.length && a.every((item, index) => item === b[index])
}

// `useStore` is not typed per node type; every node and edge on this canvas
// is a canvas node or edge (`CanvasView` only renders those).
function selectSelection(state: ReactFlowState): CanvasSelection {
  return {
    nodes: state.nodes.filter((node) => node.selected) as CanvasNode[],
    edges: state.edges.filter((edge) => edge.selected) as CanvasEdge[],
  }
}

function sameSelection(a: CanvasSelection, b: CanvasSelection): boolean {
  return sameItems(a.nodes, b.nodes) && sameItems(a.edges, b.edges)
}

/**
 * The selected nodes and edges (selection is local to each user). Re-renders
 * only when a selected item or the selection itself changes.
 */
export function useCanvasSelection(): CanvasSelection {
  return useStore(selectSelection, sameSelection)
}
