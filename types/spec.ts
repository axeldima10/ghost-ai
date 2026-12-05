/** A generated spec as listed to the client: metadata only, no content or URL. */
export interface ProjectSpecSummary {
  id: string
  /** Download file name, `{project-slug}-spec-{yyyy-mm-dd}.md`. */
  fileName: string
  /** ISO 8601 timestamp. */
  createdAt: string
}

/** Response of `GET /api/projects/[projectId]/specs`. */
export interface ProjectSpecList {
  specs: ProjectSpecSummary[]
}
