import { auth } from "@clerk/nextjs/server"

import { notFound, ownershipError, unauthorized } from "@/lib/api-response"
import { removeCollaborator } from "@/lib/collaborators"
import { checkProjectOwnership } from "@/lib/projects"

/** Removes a collaborator from a project. Owner only. */
export async function DELETE(
  _request: Request,
  ctx: RouteContext<"/api/projects/[projectId]/collaborators/[collaboratorId]">,
) {
  const { userId } = await auth()
  if (!userId) return unauthorized()

  const { projectId, collaboratorId } = await ctx.params
  const check = await checkProjectOwnership(projectId, userId)
  if (check !== "owner") return ownershipError(check)

  const removed = await removeCollaborator(projectId, collaboratorId)
  if (!removed) return notFound()
  return Response.json({ deleted: true, id: collaboratorId })
}
