import {
  badRequest,
  conflict,
  notFound,
  ownershipError,
  unauthorized,
} from "@/lib/api-response"
import { enrichCollaborators } from "@/lib/clerk-users"
import { addCollaborator, listCollaborators } from "@/lib/collaborators"
import { getCurrentIdentity, getProjectAccess } from "@/lib/project-access"
import { parseInviteCollaboratorInput } from "@/lib/project-input"
import { checkProjectOwnership } from "@/lib/projects"
import type { CollaboratorList } from "@/types/collaborator"

/**
 * Lists a project's collaborators with Clerk names and avatars.
 * Owner or collaborator. Response: `{ collaborators, isOwner }`.
 */
export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/projects/[projectId]/collaborators">,
) {
  const identity = await getCurrentIdentity()
  if (!identity) return unauthorized()

  const { projectId } = await ctx.params
  const access = await getProjectAccess(projectId, identity)
  if (!access) return notFound()

  const collaborators = await enrichCollaborators(
    await listCollaborators(projectId),
  )
  return Response.json({
    collaborators,
    isOwner: access.role === "owner",
  } satisfies CollaboratorList)
}

/** Invites a collaborator by email. Owner only. Body: `{ email: string }`. */
export async function POST(
  request: Request,
  ctx: RouteContext<"/api/projects/[projectId]/collaborators">,
) {
  const identity = await getCurrentIdentity()
  if (!identity) return unauthorized()

  const input = await parseInviteCollaboratorInput(request)
  if (!input.ok) return badRequest(input.error)

  const { projectId } = await ctx.params
  const check = await checkProjectOwnership(projectId, identity.userId)
  if (check !== "owner") return ownershipError(check)

  const { email } = input.value
  if (email === identity.primaryEmail?.toLowerCase()) {
    return badRequest("You already own this project")
  }

  const record = await addCollaborator(projectId, email)
  if (!record) return conflict("This email is already a collaborator")

  const [collaborator] = await enrichCollaborators([record])
  return Response.json({ collaborator }, { status: 201 })
}
