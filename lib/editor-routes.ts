export const EDITOR_HOME_PATH = "/editor"

/** The workspace page of a project; its ID is also its Liveblocks room ID. */
export function workspacePath(projectId: string): string {
  return `${EDITOR_HOME_PATH}/${encodeURIComponent(projectId)}`
}
