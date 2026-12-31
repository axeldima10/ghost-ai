import { isComponentNode } from "@/lib/canvas-nodes"
import type { DesignBasis, DesignBasisConnection } from "@/lib/lld/schema"
import { isComponentKind } from "@/lib/node-details"
import { componentKindName } from "@/lib/system-components"
import type { CanvasEdge, CanvasNode, ComponentNode } from "@/types/canvas"

// Freshness of a low-level design (spec 53): what a design was made from (the
// component's label, kind, technology and description, and its connections)
// and a short hash of it. Saved with each design; the client computes it
// again from the live canvas: same hash = up to date. Pure, shared by the
// task and the client.

/** What the basis needs from a node and an edge (live canvas or snapshot). */
type BasisNode = Pick<CanvasNode, "id" | "type" | "data">
type BasisEdge = Pick<CanvasEdge, "id" | "source" | "target" | "data">

function oneLine(text: string | undefined): string {
  return (text ?? "").replace(/\s+/g, " ").trim()
}

/** The name a component goes by: its label, else its kind's English name. */
export function componentNameOf(node: Pick<ComponentNode, "id" | "data">): string {
  const label = oneLine(node.data.label)
  if (label) return label
  return isComponentKind(node.data.kind) ? componentKindName(node.data.kind) : node.id
}

function compareConnections(a: DesignBasisConnection, b: DesignBasisConnection): number {
  return (
    a.direction.localeCompare(b.direction) ||
    a.other.localeCompare(b.other) ||
    a.label.localeCompare(b.label) ||
    a.protocol.localeCompare(b.protocol) ||
    a.flow.localeCompare(b.flow)
  )
}

/**
 * What a design of `nodeId` is made from, or null when the node is not a
 * component on this canvas. Connections are sorted, so the same canvas
 * gives the same basis on every client.
 */
export function designBasisOf(
  nodes: readonly BasisNode[],
  edges: readonly BasisEdge[],
  nodeId: string,
): DesignBasis | null {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const node = byId.get(nodeId)
  if (!node || !isComponentNode(node)) return null
  const connections: DesignBasisConnection[] = []
  for (const edge of edges) {
    if (edge.source !== nodeId && edge.target !== nodeId) continue
    const direction = edge.source === nodeId ? "out" : "in"
    const otherId = direction === "out" ? edge.target : edge.source
    const other = byId.get(otherId)
    connections.push({
      direction,
      other: otherId,
      otherLabel: other && isComponentNode(other) ? oneLine(other.data.label) : "",
      otherKind: other && isComponentNode(other) ? (other.data.kind ?? "") : "",
      label: oneLine(edge.data?.label),
      protocol: edge.data?.protocol ?? "",
      flow: edge.data?.flow ?? "",
    })
  }
  connections.sort(compareConnections)
  return {
    label: oneLine(node.data.label),
    kind: node.data.kind ?? "",
    tech: node.data.tech ?? "",
    description: oneLine(node.data.description),
    connections,
  }
}

/** 32-bit FNV-1a of a string, as 8 hex digits. */
function fnv1a(text: string, seed: number): string {
  let hash = seed >>> 0
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash.toString(16).padStart(8, "0")
}

/** A short, stable hash of a basis (16 hex digits). */
export function designBasisHash(basis: DesignBasis): string {
  const text = JSON.stringify([
    basis.label,
    basis.kind,
    basis.tech,
    basis.description,
    basis.connections.map((c) => [c.direction, c.other, c.otherLabel, c.otherKind, c.label, c.protocol, c.flow]),
  ])
  return `${fnv1a(text, 0x811c9dc5)}${fnv1a(text, 0x01000193)}`
}

/** Why a design is out of date; worded per language by the reader. */
export type DesignChange =
  | { code: "labelChanged"; from: string; to: string }
  | { code: "kindChanged"; from: string; to: string }
  | { code: "techChanged"; from: string; to: string }
  | { code: "descriptionChanged" }
  | { code: "connectionsChanged"; added: number; removed: number; changed: number }

function connectionKey(connection: DesignBasisConnection): string {
  return `${connection.direction}|${connection.other}`
}

function sameConnection(a: DesignBasisConnection, b: DesignBasisConnection): boolean {
  return (
    a.label === b.label &&
    a.protocol === b.protocol &&
    a.flow === b.flow &&
    a.otherLabel === b.otherLabel &&
    a.otherKind === b.otherKind
  )
}

/** What changed between the saved basis and the live one; empty when nothing did. */
export function designChanges(saved: DesignBasis, live: DesignBasis): DesignChange[] {
  const changes: DesignChange[] = []
  if (saved.label !== live.label) changes.push({ code: "labelChanged", from: saved.label, to: live.label })
  if (saved.kind !== live.kind) changes.push({ code: "kindChanged", from: saved.kind, to: live.kind })
  if (saved.tech !== live.tech) changes.push({ code: "techChanged", from: saved.tech, to: live.tech })
  if (saved.description !== live.description) changes.push({ code: "descriptionChanged" })

  const before = new Map<string, DesignBasisConnection[]>()
  for (const connection of saved.connections) {
    const key = connectionKey(connection)
    before.set(key, [...(before.get(key) ?? []), connection])
  }
  let added = 0
  let changed = 0
  for (const connection of live.connections) {
    const key = connectionKey(connection)
    const candidates = before.get(key) ?? []
    const exact = candidates.findIndex((item) => sameConnection(item, connection))
    if (exact >= 0) {
      candidates.splice(exact, 1)
    } else if (candidates.length > 0) {
      candidates.shift()
      changed += 1
    } else {
      added += 1
    }
  }
  const removed = [...before.values()].reduce((sum, list) => sum + list.length, 0)
  if (added + removed + changed > 0) changes.push({ code: "connectionsChanged", added, removed, changed })
  return changes
}

/** A design's state against the live canvas. */
export type DesignFreshness =
  | { state: "fresh" }
  | { state: "stale"; changes: DesignChange[] }
  | { state: "removed" }

/** Compares a saved design's basis with the live canvas. */
export function designFreshness(
  saved: { basis: DesignBasis | null; basisHash: string },
  live: DesignBasis | null,
): DesignFreshness {
  if (!live) return { state: "removed" }
  if (designBasisHash(live) === saved.basisHash) return { state: "fresh" }
  const changes = saved.basis ? designChanges(saved.basis, live) : []
  // A hash difference with no visible change (an older basis): still stale.
  return { state: "stale", changes }
}
