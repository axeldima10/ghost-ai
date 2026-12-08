"use client"

import { createContext, useContext, useEffect, useRef, useState } from "react"

import type { CanvasEdge, CanvasNode } from "@/types/canvas"

/** How long items count as new: the longest arrival animation, plus a margin. */
const ARRIVAL_MS = 450

const EMPTY: ReadonlySet<string> = new Set()

export interface CanvasArrivals {
  /** Nodes that appeared while Ghost AI was working (spec 43). */
  aiNodeIds: ReadonlySet<string>
  /** Edges that appeared since the canvas opened. */
  edgeIds: ReadonlySet<string>
}

/**
 * What just appeared on the canvas, for the arrival animations (spec 43):
 * every new edge (drawn by anyone, added by a template or the AI), and the
 * nodes that appeared while an AI run was active. What was there when the
 * canvas opened never counts. Each set empties shortly after.
 */
export function useCanvasArrivals(
  nodes: readonly CanvasNode[],
  edges: readonly CanvasEdge[],
  isGenerating: boolean,
): CanvasArrivals {
  const known = useRef<{ nodes: Set<string>; edges: Set<string> } | null>(null)
  const [aiNodeIds, setAiNodeIds] = useState<ReadonlySet<string>>(EMPTY)
  const [edgeIds, setEdgeIds] = useState<ReadonlySet<string>>(EMPTY)

  useEffect(() => {
    if (!known.current) {
      known.current = {
        nodes: new Set(nodes.map((node) => node.id)),
        edges: new Set(edges.map((edge) => edge.id)),
      }
      return
    }
    const seen = known.current
    const freshNodes = nodes.filter((node) => !seen.nodes.has(node.id)).map((node) => node.id)
    const freshEdges = edges.filter((edge) => !seen.edges.has(edge.id)).map((edge) => edge.id)
    freshNodes.forEach((id) => seen.nodes.add(id))
    freshEdges.forEach((id) => seen.edges.add(id))
    if (isGenerating && freshNodes.length > 0) {
      setAiNodeIds((current) => new Set([...current, ...freshNodes]))
    }
    if (freshEdges.length > 0) {
      setEdgeIds((current) => new Set([...current, ...freshEdges]))
    }
  }, [nodes, edges, isGenerating])

  useEffect(() => {
    if (aiNodeIds.size === 0) return
    const timer = setTimeout(() => setAiNodeIds(EMPTY), ARRIVAL_MS)
    return () => clearTimeout(timer)
  }, [aiNodeIds])

  useEffect(() => {
    if (edgeIds.size === 0) return
    const timer = setTimeout(() => setEdgeIds(EMPTY), ARRIVAL_MS)
    return () => clearTimeout(timer)
  }, [edgeIds])

  return { aiNodeIds, edgeIds }
}

/** The edges that just appeared, for `CanvasEdgeView`'s draw-in. */
export const NewEdgesContext = createContext<ReadonlySet<string>>(EMPTY)

export function useIsNewEdge(id: string): boolean {
  return useContext(NewEdgesContext).has(id)
}
