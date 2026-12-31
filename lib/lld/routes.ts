// Client URLs of the low-level design routes (spec 53).

/** `GET` the latest design of each component and the latest flow set (metadata). */
export function projectDesignsUrl(projectId: string): string {
  return `/api/projects/${encodeURIComponent(projectId)}/designs`
}

/** `GET` one design document; `DELETE` a removed component's designs. */
export function designUrl(projectId: string, designId: string): string {
  return `${projectDesignsUrl(projectId)}/${encodeURIComponent(designId)}`
}

/** `GET` one component's design as a Markdown attachment. */
export function designExportUrl(projectId: string, designId: string): string {
  return `${designUrl(projectId, designId)}/export`
}

/** `GET` every design and the flows as one Markdown attachment. */
export function allDesignsExportUrl(projectId: string): string {
  return `${projectDesignsUrl(projectId)}/export`
}

/** `GET` the project's latest flows. */
export function designFlowsUrl(projectId: string): string {
  return `${projectDesignsUrl(projectId)}/flows`
}
