import { UnexpectedResponseError } from "@/lib/api-client"
import type { Collaborator, CollaboratorList } from "@/types/collaborator"

function isCollaborator(value: unknown): value is Collaborator {
  if (typeof value !== "object" || value === null) return false
  const record = value as Record<string, unknown>
  return (
    typeof record.id === "string" &&
    typeof record.email === "string" &&
    (record.name === null || typeof record.name === "string") &&
    (record.imageUrl === null || typeof record.imageUrl === "string")
  )
}

/** Validates `GET /api/projects/[projectId]/collaborators`'s answer. */
export function readCollaboratorList(data: unknown): CollaboratorList {
  if (typeof data === "object" && data !== null) {
    const { collaborators, isOwner } = data as Record<string, unknown>
    if (
      Array.isArray(collaborators) &&
      collaborators.every(isCollaborator) &&
      typeof isOwner === "boolean"
    ) {
      return { collaborators, isOwner }
    }
  }
  throw new UnexpectedResponseError()
}

/** Validates the answer of an invite: `{ collaborator }`. */
export function readCollaborator(data: unknown): Collaborator {
  if (typeof data === "object" && data !== null) {
    const { collaborator } = data as Record<string, unknown>
    if (isCollaborator(collaborator)) return collaborator
  }
  throw new UnexpectedResponseError()
}
