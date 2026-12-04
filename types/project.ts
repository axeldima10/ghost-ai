/** A project as listed in the editor sidebar. */
export interface ProjectSummary {
  id: string
  name: string
  slug: string
  /** True when the current user owns the project; false for shared projects. */
  isOwner: boolean
}
