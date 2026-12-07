/** A project as listed in the editor sidebar. `id` is also its Liveblocks room ID. */
export interface ProjectSummary {
  id: string
  name: string
  /** Last change to the project or its saved canvas, as an ISO date. */
  updatedAt: string
}

/** The sidebar's two lists: projects the user owns and projects shared with them. */
export interface EditorProjects {
  ownedProjects: ProjectSummary[]
  sharedProjects: ProjectSummary[]
}
