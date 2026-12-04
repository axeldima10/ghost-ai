/** A project collaborator, enriched with Clerk profile data when available. */
export interface Collaborator {
  id: string
  email: string
  /** Clerk display name; null when no Clerk user has this email or it has no name. */
  name: string | null
  /** Clerk avatar URL; null when no Clerk user has this email. */
  imageUrl: string | null
}

/** Response of `GET /api/projects/[projectId]/collaborators`. */
export interface CollaboratorList {
  collaborators: Collaborator[]
  /** Whether the requester owns the project (and may invite or remove). */
  isOwner: boolean
}
