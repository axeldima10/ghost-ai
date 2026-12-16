"use client"

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react"

import { useStoreApi, type ReactFlowState } from "@xyflow/react"

import {
  placeLabelsAround,
  zoneTitleBox,
  type FixedLabel,
  type Box,
  type LabelInput,
  type LabelPlacement,
} from "@/lib/edge-label-layout"
import { CANVAS_ZONE_TYPE } from "@/types/canvas"

/** What a connection tells the layout: its drawn path and its label's size. */
export interface EdgeLabelEntry {
  path: string
  /** 0 when the connection shows no label: its line is still avoided. */
  width: number
  height: number
  pillHeight: number
  selected: boolean
  /**
   * Where the user put the label (spec 50): the pill's center. It is not
   * moved, and the placed labels go around it.
   */
  fixed?: { x: number; y: number }
}

/** An untitled zone shows its kind's name: about this many characters. */
const UNTITLED_ZONE_LENGTH = 10

type InternalNode = ReactFlowState["nodeLookup"] extends Map<string, infer Node> ? Node : never

/**
 * The boxes labels avoid: every node but zones, and each zone's title.
 * Positions are absolute (React Flow's internals), sizes as measured.
 */
function obstaclesOf(nodeLookup: ReactFlowState["nodeLookup"]): Box[] {
  const boxes: Box[] = []
  for (const node of nodeLookup.values() as Iterable<InternalNode>) {
    if (node.hidden) continue
    const width = node.measured.width ?? node.width ?? 0
    const height = node.measured.height ?? node.height ?? 0
    if (width <= 0 || height <= 0) continue
    const box = { x: node.internals.positionAbsolute.x, y: node.internals.positionAbsolute.y, width, height }
    if (node.type === CANVAS_ZONE_TYPE) {
      const label = (node.data as { label?: string }).label ?? ""
      boxes.push(zoneTitleBox(box, label || " ".repeat(UNTITLED_ZONE_LENGTH)))
    } else {
      boxes.push(box)
    }
  }
  return boxes
}

function samePlacement(a: LabelPlacement | undefined, b: LabelPlacement | undefined): boolean {
  if (!a || !b) return a === b
  return a.x === b.x && a.y === b.y && a.place === b.place && a.crowded === b.crowded
}

function sameEntry(a: EdgeLabelEntry, b: EdgeLabelEntry): boolean {
  return (
    a.path === b.path &&
    a.width === b.width &&
    a.height === b.height &&
    a.pillHeight === b.pillHeight &&
    a.selected === b.selected &&
    a.fixed?.x === b.fixed?.x &&
    a.fixed?.y === b.fixed?.y
  )
}

/**
 * Holds every connection's path and label size and places the labels
 * (spec 38a) once per animation frame after anything changes: a
 * connection's path or label, or a node (moved, resized, added).
 */
class EdgeLabelLayout {
  private entries = new Map<string, EdgeLabelEntry>()
  private placements = new Map<string, LabelPlacement>()
  private listeners = new Map<string, Set<() => void>>()
  private frame = 0

  constructor(private readonly nodeLookup: () => ReactFlowState["nodeLookup"]) {}

  set(id: string, entry: EdgeLabelEntry) {
    const current = this.entries.get(id)
    if (current && sameEntry(current, entry)) return
    this.entries.set(id, entry)
    this.schedule()
  }

  remove(id: string) {
    if (!this.entries.delete(id)) return
    this.schedule()
  }

  placement(id: string): LabelPlacement | undefined {
    return this.placements.get(id)
  }

  subscribe(id: string, listener: () => void): () => void {
    let set = this.listeners.get(id)
    if (!set) {
      set = new Set()
      this.listeners.set(id, set)
    }
    set.add(listener)
    return () => {
      set.delete(listener)
      if (set.size === 0) this.listeners.delete(id)
    }
  }

  schedule() {
    if (this.frame !== 0) return
    this.frame = requestAnimationFrame(() => {
      this.frame = 0
      this.place()
    })
  }

  dispose() {
    if (this.frame !== 0) cancelAnimationFrame(this.frame)
    this.frame = 0
  }

  private place() {
    const labels: LabelInput[] = []
    const fixed: FixedLabel[] = []
    for (const [id, entry] of this.entries) {
      if (entry.fixed) {
        const { width, height, pillHeight } = entry
        fixed.push({ id, ...entry.fixed, width, height, pillHeight })
        continue
      }
      labels.push({
        id,
        path: entry.path,
        width: entry.width,
        height: entry.height,
        pillHeight: entry.pillHeight,
        first: entry.selected,
      })
    }
    const next = placeLabelsAround(labels, fixed, obstaclesOf(this.nodeLookup()))
    const changed: string[] = []
    for (const id of new Set([...this.placements.keys(), ...next.keys()])) {
      if (!samePlacement(this.placements.get(id), next.get(id))) changed.push(id)
    }
    this.placements = next
    for (const id of changed) {
      for (const listener of this.listeners.get(id) ?? []) listener()
    }
  }
}

const LayoutContext = createContext<EdgeLabelLayout | null>(null)

/**
 * Places the connection labels of the canvas around it (inside React
 * Flow's provider). Nothing is saved: every client computes the same
 * placement from the same diagram.
 */
export function EdgeLabelPlacementProvider({ children }: { children: ReactNode }) {
  const store = useStoreApi()
  const [layout] = useState(() => new EdgeLabelLayout(() => store.getState().nodeLookup))
  useEffect(() => {
    // Nodes moved, resized, added or removed: place the labels again.
    let nodes = store.getState().nodes
    const unsubscribe = store.subscribe((state) => {
      if (state.nodes === nodes) return
      nodes = state.nodes
      layout.schedule()
    })
    layout.schedule()
    return () => {
      unsubscribe()
      layout.dispose()
    }
  }, [store, layout])
  return <LayoutContext.Provider value={layout}>{children}</LayoutContext.Provider>
}

const noSubscription = () => () => {}

/**
 * Registers a connection with the label layout and returns where its label
 * goes: `undefined` until placed, `null` outside the provider. `entry` is
 * `null` to keep the last placement as it is (while the label is edited).
 */
export function useEdgeLabelPlacement(id: string, entry: EdgeLabelEntry | null): LabelPlacement | null | undefined {
  const layout = useContext(LayoutContext)
  const path = entry?.path
  const width = entry?.width
  const height = entry?.height
  const pillHeight = entry?.pillHeight
  const selected = entry?.selected
  const fixedX = entry?.fixed?.x
  const fixedY = entry?.fixed?.y
  useEffect(() => {
    if (!layout || path === undefined) return
    layout.set(id, {
      path,
      width: width ?? 0,
      height: height ?? 0,
      pillHeight: pillHeight ?? 0,
      selected: selected ?? false,
      ...(fixedX !== undefined && fixedY !== undefined && { fixed: { x: fixedX, y: fixedY } }),
    })
  }, [layout, id, path, width, height, pillHeight, selected, fixedX, fixedY])
  useEffect(() => {
    if (!layout) return
    return () => layout.remove(id)
  }, [layout, id])
  const subscribe = useCallback(
    (listener: () => void) => (layout ? layout.subscribe(id, listener) : noSubscription()),
    [layout, id],
  )
  return useSyncExternalStore(
    subscribe,
    () => (layout ? layout.placement(id) : null),
    () => (layout ? undefined : null),
  )
}
