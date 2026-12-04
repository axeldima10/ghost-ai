import { auth } from "@clerk/nextjs/server"

import {
  badRequest,
  forbidden,
  notFound,
  unauthorized,
} from "@/lib/api-response"
import { parseRenameProjectInput } from "@/lib/project-input"
import {
  checkProjectOwnership,
  deleteOwnedProject,
  renameOwnedProject,
  type OwnershipCheck,
} from "@/lib/projects"

function ownershipError(check: Exclude<OwnershipCheck, "owner">): Response {
  return check === "forbidden" ? forbidden() : notFound()
}

/** Renames a project. Owner only. Body: `{ name: string }`. */
export async function PATCH(
  request: Request,
  ctx: RouteContext<"/api/projects/[projectId]">,
) {
  const { userId } = await auth()
  if (!userId) return unauthorized()

  const input = await parseRenameProjectInput(request)
  if (!input.ok) return badRequest(input.error)

  const { projectId } = await ctx.params
  const check = await checkProjectOwnership(projectId, userId)
  if (check !== "owner") return ownershipError(check)

  const project = await renameOwnedProject(projectId, userId, input.value.name)
  if (!project) return notFound()
  return Response.json({ project })
}

/** Deletes a project and its collaborators (cascade). Owner only. */
export async function DELETE(
  _request: Request,
  ctx: RouteContext<"/api/projects/[projectId]">,
) {
  const { userId } = await auth()
  if (!userId) return unauthorized()

  const { projectId } = await ctx.params
  const check = await checkProjectOwnership(projectId, userId)
  if (check !== "owner") return ownershipError(check)

  const deleted = await deleteOwnedProject(projectId, userId)
  if (!deleted) return notFound()
  return Response.json({ deleted: true, id: projectId })
}
