import type { DesignBasis, DesignType } from "@/lib/lld/schema"

// What the low-level design routes answer (spec 53). Blob URLs never reach
// the client.

/** The latest design of one component, as listed. */
export interface DesignSummary {
  nodeId: string
  designId: string
  designType: DesignType
  /** What the design was made from, so the client can say what changed (my addition to the spec's list). */
  basis: DesignBasis | null
  basisHash: string
  createdAt: string
}

/** `GET /api/projects/[projectId]/designs`. */
export interface DesignList {
  components: DesignSummary[]
  flows: { setId: string; flowCount: number; createdAt: string } | null
}
