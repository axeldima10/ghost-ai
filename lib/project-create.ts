import {
  ApiError,
  requestApi,
  UnexpectedResponseError,
} from "@/lib/api-client"

// Client-side project creation, shared by the Create dialog and the home's
// "Describe a system" prompt. The client picks the project / room ID
// (`toProjectRoomId`), so a create whose answer was lost can be reconciled
// before trying again instead of creating a second project.

/**
 * Whether a failed create may still have created the project on the server:
 * the request never got an answer, or the server failed while handling it.
 */
export function isUnconfirmedFailure(error: unknown): boolean {
  return !(error instanceof ApiError) || error.status >= 500
}

/** Whether the failure is a confirmed ID collision (409). */
export function isIdCollision(error: unknown): boolean {
  return error instanceof ApiError && error.status === 409
}

function readCreatedProjectId(data: unknown): string {
  if (
    typeof data === "object" &&
    data !== null &&
    "project" in data &&
    typeof data.project === "object" &&
    data.project !== null &&
    "id" in data.project &&
    typeof data.project.id === "string"
  ) {
    return data.project.id
  }
  throw new UnexpectedResponseError()
}

/** Whether the signed-in user owns a project with this ID. */
export async function ownsProject(projectId: string): Promise<boolean> {
  const data = await requestApi("/api/projects", { method: "GET" })
  if (
    typeof data !== "object" ||
    data === null ||
    !("projects" in data) ||
    !Array.isArray(data.projects)
  ) {
    throw new UnexpectedResponseError()
  }
  return data.projects.some(
    (project: unknown) =>
      typeof project === "object" &&
      project !== null &&
      "id" in project &&
      project.id === projectId,
  )
}

/** Creates a project with the given name and ID; resolves to its ID. */
export async function postProject(name: string, id: string): Promise<string> {
  const data = await requestApi("/api/projects", {
    method: "POST",
    body: { name, id },
  })
  return readCreatedProjectId(data)
}
