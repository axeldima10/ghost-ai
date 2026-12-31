import { designBasisHash, designBasisOf } from "@/lib/lld/basis"
import { designableComponents, lldCanvasOf } from "@/lib/lld/canvas"
import type { LldRunMode } from "@/lib/lld/input"
import { LLD_LIMITS } from "@/lib/lld/schema"
import type { CanvasEdge, CanvasNode } from "@/types/canvas"

// Which components a low-level design run designs (spec 53), and how many
// model calls it makes. Pure: the route decides with it, and the client's
// dialog shows the same numbers.

type CanvasLikeNode = Pick<CanvasNode, "id" | "type" | "data">
type CanvasLikeEdge = Pick<CanvasEdge, "id" | "source" | "target" | "data">

/** The latest design of a component, as listed. */
export interface LatestDesignRef {
  nodeId: string
  basisHash: string
}

export type ComponentSelection =
  | { ok: true; nodeIds: string[] }
  | { ok: false; error: "nothing_to_design" | "too_many_components"; count: number }

/**
 * The components to design, in canvas order: the designable components
 * (or those of `nodeIds` that are), filtered by `mode`: `missing` (no
 * design yet), `outdated` (no design, or one made from a different canvas),
 * `all`. More than 30 is refused, none is "nothing to design".
 */
export function selectComponentsToDesign(
  nodes: readonly CanvasLikeNode[],
  edges: readonly CanvasLikeEdge[],
  latest: readonly LatestDesignRef[],
  mode: LldRunMode,
  nodeIds?: readonly string[],
): ComponentSelection {
  const canvas = lldCanvasOf(nodes, edges)
  const hashes = new Map(latest.map((design) => [design.nodeId, design.basisHash]))
  const wanted = nodeIds ? new Set(nodeIds) : null
  const picked = designableComponents(canvas)
    .filter((component) => !wanted || wanted.has(component.id))
    .filter((component) => {
      if (mode === "all") return true
      const saved = hashes.get(component.id)
      if (saved === undefined) return true
      if (mode === "missing") return false
      const basis = designBasisOf(nodes, edges, component.id)
      return basis !== null && designBasisHash(basis) !== saved
    })
    .map((component) => component.id)
  if (picked.length === 0) return { ok: false, error: "nothing_to_design", count: 0 }
  if (picked.length > LLD_LIMITS.componentsPerRun) {
    return { ok: false, error: "too_many_components", count: picked.length }
  }
  return { ok: true, nodeIds: picked }
}

/**
 * Whether a run settles shared names first: when it designs several
 * components, or the project has no designs yet.
 */
export function runNeedsContracts(componentCount: number, hasDesigns: boolean): boolean {
  return componentCount > 1 || !hasDesigns
}

/** Model calls a run makes: one per component, plus contracts when needed, plus the flows. */
export function lldModelCalls(componentCount: number, hasDesigns: boolean): number {
  return componentCount + (runNeedsContracts(componentCount, hasDesigns) ? 1 : 0) + 1
}
