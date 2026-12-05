/** `GET` lists a project's specs (metadata only). */
export function projectSpecsUrl(projectId: string): string {
  return `/api/projects/${encodeURIComponent(projectId)}/specs`
}

/** `GET` streams one spec as a Markdown attachment. */
export function specDownloadUrl(projectId: string, specId: string): string {
  return `${projectSpecsUrl(projectId)}/${encodeURIComponent(specId)}/download`
}
